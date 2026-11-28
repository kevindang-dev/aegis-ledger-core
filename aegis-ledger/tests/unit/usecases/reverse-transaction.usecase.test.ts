import { describe, it, expect, beforeEach } from 'vitest';
import { PostTransactionUseCase } from '../../../src/ledger/usecases/post-transaction.usecase.js';
import { ReverseTransactionUseCase } from '../../../src/ledger/usecases/reverse-transaction.usecase.js';
import { ILedgerRepository, LedgerTotals } from '../../../src/ledger/usecases/ports/ledger-repository.port.js';
import { IUnitOfWork, UnitOfWorkRepositories } from '../../../src/ledger/usecases/ports/unit-of-work.port.js';
import { IIdempotencyStore, IdempotencyRecord } from '../../../src/ledger/usecases/ports/idempotency-store.port.js';
import { Account } from '../../../src/ledger/domain/entities/account.entity.js';
import { Transaction } from '../../../src/ledger/domain/entities/transaction.entity.js';
import { Currency } from '../../../src/ledger/domain/value-objects/currency.vo.js';
import { Money } from '../../../src/ledger/domain/value-objects/money.vo.js';
import {
  CannotReverseReversalError,
  IdempotencyConflictError,
  TransactionAlreadyReversedError,
  TransactionNotFoundError,
} from '../../../src/ledger/domain/exceptions/ledger.exceptions.js';

class InMemoryLedgerRepository implements ILedgerRepository {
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
    return Array.from(this.transactions.values()).slice(0, limit).map((t) => this.cloneTransaction(t));
  }

  async getLedgerTotals(): Promise<LedgerTotals> {
    let totalDebits = 0n;
    let totalCredits = 0n;
    for (const tx of this.transactions.values()) {
      for (const e of tx.entries) {
        if (e.direction === 'DEBIT') totalDebits += e.amount.amount;
        else totalCredits += e.amount.amount;
      }
    }
    return { totalDebits, totalCredits, byCurrency: [] };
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

class InMemoryUnitOfWork implements IUnitOfWork {
  constructor(
    private readonly repo: InMemoryLedgerRepository,
    private readonly idempotencyStore: IIdempotencyStore
  ) {}

  async execute<T>(work: (repos: UnitOfWorkRepositories) => Promise<T>): Promise<T> {
    return work({ ledgerRepo: this.repo, idempotencyStore: this.idempotencyStore });
  }
}

class InMemoryIdempotencyStore implements IIdempotencyStore {
  public records = new Map<string, IdempotencyRecord>();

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

describe('ReverseTransactionUseCase', () => {
  let repo: InMemoryLedgerRepository;
  let idempStore: InMemoryIdempotencyStore;
  let postUseCase: PostTransactionUseCase;
  let reverseUseCase: ReverseTransactionUseCase;
  const USD = Currency.USD();

  beforeEach(async () => {
    repo = new InMemoryLedgerRepository();
    idempStore = new InMemoryIdempotencyStore();
    const uow = new InMemoryUnitOfWork(repo, idempStore);
    postUseCase = new PostTransactionUseCase(uow, idempStore);
    reverseUseCase = new ReverseTransactionUseCase(uow, idempStore);

    await repo.saveAccount(
      Account.create(
        {
          code: '1010',
          name: 'User A Wallet',
          type: 'LIABILITY',
          currency: USD,
          initialBalance: Money.create(50000n, USD).getValue(),
        },
        'acc-a'
      ).getValue()
    );

    await repo.saveAccount(
      Account.create(
        {
          code: '1020',
          name: 'User B Wallet',
          type: 'LIABILITY',
          currency: USD,
          initialBalance: Money.create(10000n, USD).getValue(),
        },
        'acc-b'
      ).getValue()
    );
  });

  it('should reverse a posted transaction, restore balances, and persist REVERSED status', async () => {
    const postRes = await postUseCase.execute({
      idempotencyKey: 'tx-key-1',
      description: 'Transfer $150 A -> B',
      entries: [
        { accountId: 'acc-a', direction: 'DEBIT', amount: '15000', currency: 'USD' },
        { accountId: 'acc-b', direction: 'CREDIT', amount: '15000', currency: 'USD' },
      ],
    });
    expect(postRes.isSuccess).toBe(true);
    const txId = postRes.getValue().transactionId;

    expect((await repo.findAccountById('acc-a'))!.balance.amount).toBe(35000n);
    expect((await repo.findAccountById('acc-b'))!.balance.amount).toBe(25000n);

    const revRes = await reverseUseCase.execute({
      transactionId: txId,
      reversalIdempotencyKey: 'rev-key-1',
      reason: 'Customer requested refund',
    });

    expect(revRes.isSuccess).toBe(true);
    const revOut = revRes.getValue();
    expect(revOut.originalTransactionId).toBe(txId);
    expect(revOut.type).toBe('REVERSAL');

    // Balances restored exactly
    expect((await repo.findAccountById('acc-a'))!.balance.amount).toBe(50000n);
    expect((await repo.findAccountById('acc-b'))!.balance.amount).toBe(10000n);

    // Original transaction MUST be persisted as REVERSED
    const persistedOrig = (await repo.findTransactionById(txId))!;
    expect(persistedOrig.status).toBe('REVERSED');

    // Reversal entry IDs must be valid UUIDs (not rev-entry-...)
    const persistedRev = (await repo.findTransactionById(revOut.reversalTransactionId))!;
    for (const entry of persistedRev.entries) {
      expect(entry.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    }
  });

  it('should prevent Double Reversal when a new idempotency key is used on an already-reversed transaction', async () => {
    const postRes = await postUseCase.execute({
      idempotencyKey: 'tx-key-2',
      description: 'Transfer $50 A -> B',
      entries: [
        { accountId: 'acc-a', direction: 'DEBIT', amount: '5000', currency: 'USD' },
        { accountId: 'acc-b', direction: 'CREDIT', amount: '5000', currency: 'USD' },
      ],
    });
    const txId = postRes.getValue().transactionId;

    const firstRev = await reverseUseCase.execute({
      transactionId: txId,
      reversalIdempotencyKey: 'rev-first',
      reason: 'First reversal',
    });
    expect(firstRev.isSuccess).toBe(true);

    // Second reversal with a DIFFERENT idempotency key MUST fail
    const secondRev = await reverseUseCase.execute({
      transactionId: txId,
      reversalIdempotencyKey: 'rev-second',
      reason: 'Double reversal attempt',
    });
    expect(secondRev.isFailure).toBe(true);
    expect(secondRev.getError()).toBeInstanceOf(TransactionAlreadyReversedError);
  });

  it('should forbid reversing a transaction that is itself a REVERSAL', async () => {
    const postRes = await postUseCase.execute({
      idempotencyKey: 'tx-key-3',
      description: 'Transfer $50 A -> B',
      entries: [
        { accountId: 'acc-a', direction: 'DEBIT', amount: '5000', currency: 'USD' },
        { accountId: 'acc-b', direction: 'CREDIT', amount: '5000', currency: 'USD' },
      ],
    });
    const txId = postRes.getValue().transactionId;

    const revRes = await reverseUseCase.execute({
      transactionId: txId,
      reversalIdempotencyKey: 'rev-orig-3',
      reason: 'Valid reversal',
    });
    const reversalTxId = revRes.getValue().reversalTransactionId;

    const reverseOfReversal = await reverseUseCase.execute({
      transactionId: reversalTxId,
      reversalIdempotencyKey: 'rev-of-rev-3',
      reason: 'Illegal reversal of a reversal',
    });
    expect(reverseOfReversal.isFailure).toBe(true);
    expect(reverseOfReversal.getError()).toBeInstanceOf(CannotReverseReversalError);
  });

  it('should support idempotent replay and reject payload conflict on reversal', async () => {
    const postRes = await postUseCase.execute({
      idempotencyKey: 'tx-key-4',
      description: 'Transfer $20 A -> B',
      entries: [
        { accountId: 'acc-a', direction: 'DEBIT', amount: '2000', currency: 'USD' },
        { accountId: 'acc-b', direction: 'CREDIT', amount: '2000', currency: 'USD' },
      ],
    });
    const txId = postRes.getValue().transactionId;

    const first = await reverseUseCase.execute({
      transactionId: txId,
      reversalIdempotencyKey: 'rev-idemp-4',
      reason: 'Duplicate click',
    });
    expect(first.isSuccess).toBe(true);

    // Exact replay returns same reversal
    const replay = await reverseUseCase.execute({
      transactionId: txId,
      reversalIdempotencyKey: 'rev-idemp-4',
      reason: 'Duplicate click',
    });
    expect(replay.isSuccess).toBe(true);
    expect(replay.getValue().reversalTransactionId).toBe(first.getValue().reversalTransactionId);

    // Same key but different reason/transactionId returns IdempotencyConflictError
    const conflict = await reverseUseCase.execute({
      transactionId: txId,
      reversalIdempotencyKey: 'rev-idemp-4',
      reason: 'Different reason payload',
    });
    expect(conflict.isFailure).toBe(true);
    expect(conflict.getError()).toBeInstanceOf(IdempotencyConflictError);
  });

  it('should return TransactionNotFoundError when transaction does not exist', async () => {
    const res = await reverseUseCase.execute({
      transactionId: 'non-existent-tx',
      reversalIdempotencyKey: 'rev-missing',
      reason: 'Missing tx',
    });
    expect(res.isFailure).toBe(true);
    expect(res.getError()).toBeInstanceOf(TransactionNotFoundError);
  });
});
