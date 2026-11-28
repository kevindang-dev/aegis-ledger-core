import { describe, it, expect, beforeEach } from 'vitest';
import { PostTransactionUseCase } from '../../../src/ledger/usecases/post-transaction.usecase.js';
import { ILedgerRepository, LedgerTotals } from '../../../src/ledger/usecases/ports/ledger-repository.port.js';
import { IUnitOfWork, UnitOfWorkRepositories } from '../../../src/ledger/usecases/ports/unit-of-work.port.js';
import { IIdempotencyStore, IdempotencyRecord } from '../../../src/ledger/usecases/ports/idempotency-store.port.js';
import { Account } from '../../../src/ledger/domain/entities/account.entity.js';
import { Transaction } from '../../../src/ledger/domain/entities/transaction.entity.js';
import { Currency } from '../../../src/ledger/domain/value-objects/currency.vo.js';
import { Money } from '../../../src/ledger/domain/value-objects/money.vo.js';
import {
  ConcurrentIdempotencyRequestError,
  IdempotencyConflictError,
  AccountFrozenError,
} from '../../../src/ledger/domain/exceptions/ledger.exceptions.js';

// In-Memory Repository Stub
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
    const found: Account[] = [];
    for (const id of [...new Set(ids)].sort()) {
      const acc = this.accounts.get(id);
      if (acc) found.push(this.cloneAccount(acc));
    }
    return found;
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
    this.transactions.set(transaction.id, transaction);
  }

  async findTransactionById(id: string): Promise<Transaction | null> {
    return this.transactions.get(id) ?? null;
  }

  async findTransactionByIdempotencyKey(key: string): Promise<Transaction | null> {
    for (const tx of this.transactions.values()) {
      if (tx.idempotencyKey === key) return tx;
    }
    return null;
  }

  async listTransactions(limit: number = 50): Promise<Transaction[]> {
    return Array.from(this.transactions.values()).slice(0, limit);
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
}

// In-Memory Unit of Work Stub
class InMemoryUnitOfWork implements IUnitOfWork {
  constructor(
    private readonly repo: InMemoryLedgerRepository,
    private readonly idempotencyStore: IIdempotencyStore
  ) {}

  async execute<T>(work: (repos: UnitOfWorkRepositories) => Promise<T>): Promise<T> {
    return work({ ledgerRepo: this.repo, idempotencyStore: this.idempotencyStore });
  }
}

// In-Memory Idempotency Store Stub
class InMemoryIdempotencyStore implements IIdempotencyStore {
  public records = new Map<string, IdempotencyRecord>();

  async acquire(key: string, requestHash: string): Promise<'ACQUIRED' | 'EXISTS'> {
    if (this.records.has(key)) {
      return 'EXISTS';
    }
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
    const existing = this.records.get(key);
    if (existing) {
      existing.status = 'COMPLETED';
      existing.responsePayload = responsePayload;
      existing.transactionId = transactionId;
    }
  }

  async fail(key: string, _errorReason: string): Promise<void> {
    const existing = this.records.get(key);
    if (existing) {
      existing.status = 'FAILED';
    }
  }
}

describe('PostTransactionUseCase', () => {
  let ledgerRepo: InMemoryLedgerRepository;
  let unitOfWork: InMemoryUnitOfWork;
  let idempotencyStore: InMemoryIdempotencyStore;
  let useCase: PostTransactionUseCase;
  const USD = Currency.USD();

  beforeEach(async () => {
    ledgerRepo = new InMemoryLedgerRepository();
    idempotencyStore = new InMemoryIdempotencyStore();
    unitOfWork = new InMemoryUnitOfWork(ledgerRepo, idempotencyStore);
    useCase = new PostTransactionUseCase(unitOfWork, idempotencyStore);

    // Seed Accounts: Operating Cash ($1,000) and Customer Deposits ($1,000)
    const cashAccount = Account.create(
      {
        code: '1010',
        name: 'Operating Cash',
        type: 'ASSET',
        currency: USD,
        allowNegativeBalance: false,
        initialBalance: Money.create(100000n, USD).getValue(), // $1,000.00
      },
      'acc-cash'
    ).getValue();

    const liabilityAccount = Account.create(
      {
        code: '2010',
        name: 'Customer Deposits',
        type: 'LIABILITY',
        currency: USD,
        allowNegativeBalance: false,
        initialBalance: Money.create(100000n, USD).getValue(), // $1,000.00
      },
      'acc-deposit'
    ).getValue();

    await ledgerRepo.saveAccount(cashAccount);
    await ledgerRepo.saveAccount(liabilityAccount);
  });

  it('should post a valid balanced transaction and update account balances', async () => {
    const input = {
      idempotencyKey: 'idemp-tx-100',
      description: 'Transfer $200 from deposit to cash',
      entries: [
        {
          accountId: 'acc-cash',
          direction: 'DEBIT' as const,
          amount: '20000',
          currency: 'USD',
          description: 'Debit Cash',
        },
        {
          accountId: 'acc-deposit',
          direction: 'CREDIT' as const,
          amount: '20000',
          currency: 'USD',
          description: 'Credit Deposit',
        },
      ],
    };

    const result = await useCase.execute(input);
    expect(result.isSuccess).toBe(true);

    const output = result.getValue();
    expect(output.status).toBe('POSTED');
    expect(output.entries.length).toBe(2);

    // Verify balances
    const updatedCash = (await ledgerRepo.findAccountById('acc-cash'))!;
    const updatedDeposit = (await ledgerRepo.findAccountById('acc-deposit'))!;

    expect(updatedCash.balance.amount).toBe(120000n);
    expect(updatedDeposit.balance.amount).toBe(120000n);
  });

  it('should guarantee idempotency: duplicate requests return identical response without double posting', async () => {
    const input = {
      idempotencyKey: 'idemp-duplicate-test',
      description: 'Deposit transaction',
      entries: [
        { accountId: 'acc-cash', direction: 'DEBIT' as const, amount: '5000', currency: 'USD' },
        { accountId: 'acc-deposit', direction: 'CREDIT' as const, amount: '5000', currency: 'USD' },
      ],
    };

    const firstCall = await useCase.execute(input);
    expect(firstCall.isSuccess).toBe(true);
    const firstOutput = firstCall.getValue();

    // Second call with same idempotency key and identical payload
    const secondCall = await useCase.execute(input);
    expect(secondCall.isSuccess).toBe(true);
    const secondOutput = secondCall.getValue();

    expect(secondOutput.transactionId).toBe(firstOutput.transactionId);
    expect(secondOutput.postedAt).toBe(firstOutput.postedAt);

    const cash = (await ledgerRepo.findAccountById('acc-cash'))!;
    expect(cash.balance.amount).toBe(105000n);
  });

  it('should reject idempotency key reuse when request payload differs (IdempotencyConflictError)', async () => {
    const firstInput = {
      idempotencyKey: 'idemp-conflict-key',
      description: 'Original payment',
      entries: [
        { accountId: 'acc-cash', direction: 'DEBIT' as const, amount: '5000', currency: 'USD' },
        { accountId: 'acc-deposit', direction: 'CREDIT' as const, amount: '5000', currency: 'USD' },
      ],
    };

    const firstRes = await useCase.execute(firstInput);
    expect(firstRes.isSuccess).toBe(true);

    // Same key, different amount
    const mutatedInput = {
      ...firstInput,
      entries: [
        { accountId: 'acc-cash', direction: 'DEBIT' as const, amount: '9999', currency: 'USD' },
        { accountId: 'acc-deposit', direction: 'CREDIT' as const, amount: '9999', currency: 'USD' },
      ],
    };

    const conflictRes = await useCase.execute(mutatedInput);
    expect(conflictRes.isFailure).toBe(true);
    expect(conflictRes.getError()).toBeInstanceOf(IdempotencyConflictError);
  });

  it('should return ConcurrentIdempotencyRequestError when same key is currently PROCESSING', async () => {
    const input = {
      idempotencyKey: 'idemp-in-flight',
      description: 'In-flight request',
      entries: [
        { accountId: 'acc-cash', direction: 'DEBIT' as const, amount: '5000', currency: 'USD' },
        { accountId: 'acc-deposit', direction: 'CREDIT' as const, amount: '5000', currency: 'USD' },
      ],
    };

    // Simulate an in-flight request with the exact same canonical hash
    await useCase.execute({ ...input, idempotencyKey: 'dummy-unused' });
    const dummyHash = idempotencyStore.records.get('dummy-unused')!.requestHash;
    idempotencyStore.records.set('idemp-in-flight', {
      key: 'idemp-in-flight',
      requestHash: dummyHash,
      status: 'PROCESSING',
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60000),
    });

    const res = await useCase.execute(input);
    expect(res.isFailure).toBe(true);
    expect(res.getError()).toBeInstanceOf(ConcurrentIdempotencyRequestError);
  });

  it('should reject transaction when accounts violate overdraft limit', async () => {
    const input = {
      idempotencyKey: 'idemp-overdraft',
      description: 'Attempt to withdraw $2,000 from $1,000 account',
      entries: [
        {
          accountId: 'acc-cash',
          direction: 'CREDIT' as const,
          amount: '200000',
          currency: 'USD',
        },
        {
          accountId: 'acc-deposit',
          direction: 'DEBIT' as const,
          amount: '200000',
          currency: 'USD',
        },
      ],
    };

    const result = await useCase.execute(input);
    expect(result.isFailure).toBe(true);
    expect(result.getError().message).toContain('insufficient funds');

    const cash = (await ledgerRepo.findAccountById('acc-cash'))!;
    expect(cash.balance.amount).toBe(100000n);
  });

  it('should reject transaction targeting a FROZEN account', async () => {
    const frozen = Account.create(
      {
        code: '1099',
        name: 'Frozen Vault',
        type: 'ASSET',
        currency: USD,
        status: 'FROZEN',
        initialBalance: Money.create(10000n, USD).getValue(),
      },
      'acc-frozen'
    ).getValue();
    await ledgerRepo.saveAccount(frozen);

    const result = await useCase.execute({
      idempotencyKey: 'idemp-frozen',
      description: 'Attempt on frozen account',
      entries: [
        { accountId: 'acc-frozen', direction: 'DEBIT', amount: '500', currency: 'USD' },
        { accountId: 'acc-deposit', direction: 'CREDIT', amount: '500', currency: 'USD' },
      ],
    });

    expect(result.isFailure).toBe(true);
    expect(result.getError()).toBeInstanceOf(AccountFrozenError);
  });
});
