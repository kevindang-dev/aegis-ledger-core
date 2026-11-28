import { describe, it, expect, beforeEach } from 'vitest';
import fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import sensible from '@fastify/sensible';
import pg from 'pg';
import { buildApp } from '../../src/main/app.js';
import { loadEnvConfig } from '../../src/main/config/env.config.js';
import { TransactionController } from '../../src/ledger/delivery/http/transaction.controller.js';
import { createTransactionRouter } from '../../src/ledger/delivery/http/transaction.router.js';
import { PostTransactionUseCase } from '../../src/ledger/usecases/post-transaction.usecase.js';
import { ReverseTransactionUseCase } from '../../src/ledger/usecases/reverse-transaction.usecase.js';
import { GetAccountBalanceUseCase } from '../../src/ledger/usecases/get-balance.usecase.js';
import { CreateAccountUseCase } from '../../src/ledger/usecases/create-account.usecase.js';
import { ListAccountsUseCase } from '../../src/ledger/usecases/list-accounts.usecase.js';
import { ListTransactionsUseCase } from '../../src/ledger/usecases/list-transactions.usecase.js';
import { ILedgerRepository, LedgerTotals } from '../../src/ledger/usecases/ports/ledger-repository.port.js';
import { IUnitOfWork, UnitOfWorkRepositories } from '../../src/ledger/usecases/ports/unit-of-work.port.js';
import { IIdempotencyStore, IdempotencyRecord } from '../../src/ledger/usecases/ports/idempotency-store.port.js';
import { Account } from '../../src/ledger/domain/entities/account.entity.js';
import { Transaction } from '../../src/ledger/domain/entities/transaction.entity.js';
import { Currency } from '../../src/ledger/domain/value-objects/currency.vo.js';
import { Money } from '../../src/ledger/domain/value-objects/money.vo.js';

class MockLedgerRepository implements ILedgerRepository {
  public accounts = new Map<string, Account>();
  public transactions = new Map<string, Transaction>();

  async findAccountById(id: string): Promise<Account | null> {
    const acc = this.accounts.get(id);
    return acc ? this.cloneAccount(acc) : null;
  }

  async findAccountByCode(code: string): Promise<Account | null> {
    for (const acc of this.accounts.values()) {
      if (acc.code === code.toUpperCase()) return this.cloneAccount(acc);
    }
    return null;
  }

  async findAccountsByIds(ids: string[]): Promise<Account[]> {
    return [...new Set(ids)]
      .sort()
      .map((id) => this.accounts.get(id))
      .filter((a): a is Account => Boolean(a))
      .map((a) => this.cloneAccount(a));
  }

  async listAccounts(): Promise<Account[]> {
    return Array.from(this.accounts.values()).map((a) => this.cloneAccount(a));
  }

  async saveAccount(account: Account): Promise<void> {
    this.accounts.set(account.id, this.cloneAccount(account));
  }

  async updateAccountBalance(account: Account): Promise<void> {
    this.accounts.set(account.id, this.cloneAccount(account));
  }

  async saveTransaction(transaction: Transaction): Promise<void> {
    this.transactions.set(transaction.id, this.cloneTransaction(transaction));
  }

  async findTransactionById(id: string): Promise<Transaction | null> {
    const tx = this.transactions.get(id);
    return tx ? this.cloneTransaction(tx) : null;
  }

  async findTransactionByIdempotencyKey(key: string): Promise<Transaction | null> {
    for (const tx of this.transactions.values()) {
      if (tx.idempotencyKey === key) return this.cloneTransaction(tx);
    }
    return null;
  }

  async listTransactions(limit: number = 50): Promise<Transaction[]> {
    return Array.from(this.transactions.values())
      .reverse()
      .slice(0, limit)
      .map((t) => this.cloneTransaction(t));
  }

  async getLedgerTotals(): Promise<LedgerTotals> {
    const byCurrencyMap = new Map<string, { totalDebits: bigint; totalCredits: bigint }>();
    let totalDebits = 0n;
    let totalCredits = 0n;
    for (const tx of this.transactions.values()) {
      for (const e of tx.entries) {
        const curr = e.amount.currency.code;
        const agg = byCurrencyMap.get(curr) ?? { totalDebits: 0n, totalCredits: 0n };
        if (e.direction === 'DEBIT') {
          agg.totalDebits += e.amount.amount;
          totalDebits += e.amount.amount;
        } else {
          agg.totalCredits += e.amount.amount;
          totalCredits += e.amount.amount;
        }
        byCurrencyMap.set(curr, agg);
      }
    }
    return {
      totalDebits,
      totalCredits,
      byCurrency: Array.from(byCurrencyMap.entries()).map(([currency, v]) => ({
        currency,
        totalDebits: v.totalDebits,
        totalCredits: v.totalCredits,
      })),
    };
  }

  private cloneAccount(acc: Account): Account {
    return Account.create(
      {
        code: acc.code,
        name: acc.name,
        type: acc.type,
        currency: acc.currency,
        initialBalance: acc.balance,
        status: acc.status,
        allowNegativeBalance: acc.allowNegativeBalance,
        version: acc.version,
        createdAt: acc.createdAt,
        updatedAt: acc.updatedAt,
      },
      acc.id
    ).getValue();
  }

  private cloneTransaction(tx: Transaction): Transaction {
    return Transaction.create(
      {
        idempotencyKey: tx.idempotencyKey,
        description: tx.description,
        type: tx.type,
        reversesTransactionId: tx.reversesTransactionId,
        entries: [...tx.entries],
        status: tx.status,
        postedAt: tx.postedAt,
        createdAt: tx.createdAt,
      },
      tx.id
    ).getValue();
  }
}

class MockUnitOfWork implements IUnitOfWork {
  constructor(
    private readonly repo: MockLedgerRepository,
    private readonly idempotencyStore: IIdempotencyStore
  ) {}
  async execute<T>(work: (repos: UnitOfWorkRepositories) => Promise<T>): Promise<T> {
    return work({ ledgerRepo: this.repo, idempotencyStore: this.idempotencyStore });
  }
}

class MockIdempotencyStore implements IIdempotencyStore {
  private records = new Map<string, IdempotencyRecord>();

  async acquire(key: string, requestHash: string): Promise<'ACQUIRED' | 'EXISTS'> {
    if (this.records.has(key)) return 'EXISTS';
    this.records.set(key, {
      key,
      requestHash,
      status: 'PROCESSING',
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 86400000),
    });
    return 'ACQUIRED';
  }

  async get(key: string): Promise<IdempotencyRecord | null> {
    return this.records.get(key) ?? null;
  }

  async complete(key: string, responsePayload: unknown, transactionId?: string): Promise<void> {
    const r = this.records.get(key);
    if (r) {
      r.status = 'COMPLETED';
      r.responsePayload = responsePayload;
      r.transactionId = transactionId;
    }
  }

  async fail(key: string): Promise<void> {
    const r = this.records.get(key);
    if (r) r.status = 'FAILED';
  }
}

describe('AegisLedger HTTP Delivery & Route Integration', () => {
  let app: FastifyInstance;
  let ledgerRepo: MockLedgerRepository;
  const USD = Currency.USD();

  beforeEach(async () => {
    ledgerRepo = new MockLedgerRepository();
    const idemp = new MockIdempotencyStore();
    const uow = new MockUnitOfWork(ledgerRepo, idemp);

    const postTx = new PostTransactionUseCase(uow, idemp);
    const revTx = new ReverseTransactionUseCase(uow, idemp);
    const getBal = new GetAccountBalanceUseCase(ledgerRepo);
    const createAcc = new CreateAccountUseCase(ledgerRepo);
    const listAcc = new ListAccountsUseCase(ledgerRepo);
    const listTx = new ListTransactionsUseCase(ledgerRepo);

    const controller = new TransactionController(postTx, revTx, getBal, createAcc, listAcc, listTx);

    app = fastify();
    await app.register(cors);
    await app.register(sensible);
    await app.register(createTransactionRouter(controller), { prefix: '/v1' });
    await app.register(createTransactionRouter(controller), { prefix: '/api/v1' });

    // Seed test accounts
    const cash = Account.create(
      {
        code: '1010',
        name: 'Operating Cash',
        type: 'ASSET',
        currency: USD,
        initialBalance: Money.create(50000n, USD).getValue(),
      },
      'acc-cash-1'
    ).getValue();

    const revenue = Account.create(
      {
        code: '4010',
        name: 'Sales Revenue',
        type: 'REVENUE',
        currency: USD,
        initialBalance: Money.create(50000n, USD).getValue(),
      },
      'acc-rev-1'
    ).getValue();

    await ledgerRepo.saveAccount(cash);
    await ledgerRepo.saveAccount(revenue);
  });

  it('should return 400 Bad Request when Idempotency-Key header is missing', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/transactions',
      payload: {
        description: 'Test payment',
        entries: [
          { accountId: 'acc-cash-1', direction: 'DEBIT', amount: '1000', currency: 'USD' },
          { accountId: 'acc-rev-1', direction: 'CREDIT', amount: '1000', currency: 'USD' },
        ],
      },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.message || body.error.message).toContain('idempotency-key');
  });

  it('should successfully post a transaction via HTTP POST /v1/transactions and support idempotency replay & conflict', async () => {
    const payload = {
      description: 'Client subscription payment',
      entries: [
        { accountId: 'acc-cash-1', direction: 'DEBIT', amount: '2500', currency: 'USD' },
        { accountId: 'acc-rev-1', direction: 'CREDIT', amount: '2500', currency: 'USD' },
      ],
    };

    const response = await app.inject({
      method: 'POST',
      url: '/v1/transactions',
      headers: { 'idempotency-key': 'http-idemp-1' },
      payload,
    });

    expect(response.statusCode).toBe(201);
    const body = JSON.parse(response.body);
    expect(body.success).toBe(true);
    expect(body.data.status).toBe('POSTED');
    expect(body.data.idempotencyKey).toBe('http-idemp-1');

    // Replay same key + same payload
    const replay = await app.inject({
      method: 'POST',
      url: '/v1/transactions',
      headers: { 'idempotency-key': 'http-idemp-1' },
      payload,
    });
    expect(replay.statusCode).toBe(201);
    expect(JSON.parse(replay.body).data.transactionId).toBe(body.data.transactionId);

    // Conflict: same key + different payload
    const conflict = await app.inject({
      method: 'POST',
      url: '/v1/transactions',
      headers: { 'idempotency-key': 'http-idemp-1' },
      payload: {
        description: 'Tampered amount',
        entries: [
          { accountId: 'acc-cash-1', direction: 'DEBIT', amount: '9999', currency: 'USD' },
          { accountId: 'acc-rev-1', direction: 'CREDIT', amount: '9999', currency: 'USD' },
        ],
      },
    });
    expect(conflict.statusCode).toBe(409);
    expect(JSON.parse(conflict.body).error.code).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('should return 422 Unprocessable Entity when transaction is unbalanced', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/transactions',
      headers: {
        'idempotency-key': 'http-unbalanced-1',
      },
      payload: {
        description: 'Unbalanced payment',
        entries: [
          { accountId: 'acc-cash-1', direction: 'DEBIT', amount: '2500', currency: 'USD' },
          { accountId: 'acc-rev-1', direction: 'CREDIT', amount: '1500', currency: 'USD' },
        ],
      },
    });

    expect(response.statusCode).toBe(422);
    const body = JSON.parse(response.body);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('UNBALANCED_TRANSACTION');
  });

  it('should query account balance via GET /v1/accounts/:id/balance', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/v1/accounts/acc-cash-1/balance',
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.success).toBe(true);
    expect(body.data.accountId).toBe('acc-cash-1');
    expect(body.data.balanceFormatted).toBe('500.00');
  });

  it('should create accounts via POST /api/v1/accounts and list accounts + ledger summary via GET /api/v1/accounts', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/accounts',
      payload: {
        code: '2020',
        name: 'User Wallet',
        type: 'LIABILITY',
        currency: 'USD',
        initialBalance: '10000',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = JSON.parse(createRes.body);
    expect(created.data.code).toBe('2020');
    expect(created.data.balanceFormatted).toBe('100.00');

    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/accounts',
    });
    expect(listRes.statusCode).toBe(200);
    const listBody = JSON.parse(listRes.body);
    expect(listBody.data.accounts.length).toBe(3);
    expect(listBody.data.isBalanced).toBe(true);
    expect(listBody.data.totalDebits).toBe('0');
    expect(listBody.data.totalCredits).toBe('0');
  });

  it('should reverse a transaction, list transactions with entries/isReversed, and block double reversal', async () => {
    const postRes = await app.inject({
      method: 'POST',
      url: '/api/v1/transactions',
      headers: { 'idempotency-key': 'tx-rev-flow-1' },
      payload: {
        description: 'Payment to reverse',
        entries: [
          { accountId: 'acc-cash-1', direction: 'DEBIT', amount: '1000', currency: 'USD' },
          { accountId: 'acc-rev-1', direction: 'CREDIT', amount: '1000', currency: 'USD' },
        ],
      },
    });
    const txId = JSON.parse(postRes.body).data.transactionId;

    const revRes = await app.inject({
      method: 'POST',
      url: `/api/v1/transactions/${txId}/reversal`,
      headers: { 'idempotency-key': 'rev-flow-key-1' },
      payload: { reason: 'Accidental double charge' },
    });
    expect(revRes.statusCode).toBe(200);
    const revId = JSON.parse(revRes.body).data.reversalTransactionId;

    // Double reversal must return 409
    const doubleRev = await app.inject({
      method: 'POST',
      url: `/api/v1/transactions/${txId}/reversal`,
      headers: { 'idempotency-key': 'rev-flow-key-2' },
      payload: { reason: 'Second reversal attempt' },
    });
    expect(doubleRev.statusCode).toBe(409);
    expect(JSON.parse(doubleRev.body).error.code).toBe('TRANSACTION_ALREADY_REVERSED');

    // Reversing a reversal must return 422
    const revOfRev = await app.inject({
      method: 'POST',
      url: `/api/v1/transactions/${revId}/reversal`,
      headers: { 'idempotency-key': 'rev-flow-key-3' },
      payload: { reason: 'Reverse the reversal' },
    });
    expect(revOfRev.statusCode).toBe(422);
    expect(JSON.parse(revOfRev.body).error.code).toBe('CANNOT_REVERSE_REVERSAL');

    // List transactions shows both transactions with entries and isReversed flags
    const listTxRes = await app.inject({
      method: 'GET',
      url: '/api/v1/transactions',
    });
    expect(listTxRes.statusCode).toBe(200);
    const listTxBody = JSON.parse(listTxRes.body);
    expect(listTxBody.data.count).toBe(2);
    const original = listTxBody.data.transactions.find((t: { transactionId: string }) => t.transactionId === txId);
    expect(original.isReversed).toBe(true);
    expect(original.entries.length).toBe(2);
  });

  it('should serve /health with real Postgres SELECT 1 check and serve Interactive Workbench assets', async () => {
    const config = loadEnvConfig();
    let shouldFailDb = false;
    const mockPool = {
      query: async (sql: string) => {
        if (sql === 'SELECT 1') {
          if (shouldFailDb) throw new Error('Connection refused');
          return { rows: [{ '?column?': 1 }] };
        }
        return { rows: [] };
      },
    } as unknown as pg.Pool;

    const fullApp = buildApp(config, { pool: mockPool });

    const healthyRes = await fullApp.inject({ method: 'GET', url: '/health' });
    expect(healthyRes.statusCode).toBe(200);
    expect(JSON.parse(healthyRes.body).database).toBe('connected');

    shouldFailDb = true;
    const unhealthyRes = await fullApp.inject({ method: 'GET', url: '/health' });
    expect(unhealthyRes.statusCode).toBe(503);
    expect(JSON.parse(unhealthyRes.body).database).toBe('disconnected');

    const wbRes = await fullApp.inject({ method: 'GET', url: '/workbench' });
    expect(wbRes.statusCode).toBe(200);
    expect(wbRes.headers['content-type']).toContain('text/html');
    expect(wbRes.body).toContain('AegisLedger');

    const jsRes = await fullApp.inject({ method: 'GET', url: '/workbench/app.js' });
    expect(jsRes.statusCode).toBe(200);
    expect(jsRes.headers['content-type']).toContain('application/javascript');

    const cssRes = await fullApp.inject({ method: 'GET', url: '/workbench/styles.css' });
    expect(cssRes.statusCode).toBe(200);
    expect(cssRes.headers['content-type']).toContain('text/css');

    await fullApp.close();
  });
});
