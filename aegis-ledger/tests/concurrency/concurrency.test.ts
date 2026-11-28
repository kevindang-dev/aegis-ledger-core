import { describe, it, expect } from 'vitest';
import { Currency } from '../../src/ledger/domain/value-objects/currency.vo.js';
import { Money } from '../../src/ledger/domain/value-objects/money.vo.js';
import { Account } from '../../src/ledger/domain/entities/account.entity.js';
import { PostTransactionUseCase } from '../../src/ledger/usecases/post-transaction.usecase.js';
import { ReverseTransactionUseCase } from '../../src/ledger/usecases/reverse-transaction.usecase.js';
import { ILedgerRepository, LedgerTotals } from '../../src/ledger/usecases/ports/ledger-repository.port.js';
import { IUnitOfWork, UnitOfWorkRepositories } from '../../src/ledger/usecases/ports/unit-of-work.port.js';
import { IIdempotencyStore, IdempotencyRecord } from '../../src/ledger/usecases/ports/idempotency-store.port.js';
import { Transaction } from '../../src/ledger/domain/entities/transaction.entity.js';

// Simulated Mutex-guarded Repository to simulate pessimistic database row locking
class SimulatedPostgresRepository implements ILedgerRepository {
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

  // Simulates Postgres `SELECT ... FOR UPDATE` with canonical lock order
  async findAccountsByIds(ids: string[]): Promise<Account[]> {
    const sortedIds = [...new Set(ids)].sort();
    const results: Account[] = [];
    for (const id of sortedIds) {
      const acc = this.accounts.get(id);
      if (acc) results.push(this.cloneAccount(acc));
    }
    return results;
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

class SimulatedUnitOfWork implements IUnitOfWork {
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly repo: SimulatedPostgresRepository,
    private readonly idempStore: IIdempotencyStore
  ) {}

  async execute<T>(work: (repos: UnitOfWorkRepositories) => Promise<T>): Promise<T> {
    // Linearize concurrent transactions to simulate database row-lock serialization
    const current = this.queue;
    let release: () => void = () => {};
    this.queue = new Promise<void>((resolve) => {
      release = resolve;
    });

    await current;
    try {
      return await work({ ledgerRepo: this.repo, idempotencyStore: this.idempStore });
    } finally {
      release();
    }
  }
}

class MemoryIdempotencyStore implements IIdempotencyStore {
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

  async fail(key: string, _errorReason: string): Promise<void> {
    const r = this.records.get(key);
    if (r) r.status = 'FAILED';
  }
}

describe('Concurrency & Race-Condition Defense (Double-Spending Prevention)', () => {
  const USD = Currency.USD();

  it('should maintain strict conservation of money under concurrent bidirectional load', async () => {
    const repo = new SimulatedPostgresRepository();
    const idempStore = new MemoryIdempotencyStore();
    const uow = new SimulatedUnitOfWork(repo, idempStore);
    const useCase = new PostTransactionUseCase(uow, idempStore);

    const accA = Account.create(
      {
        code: '1010-A',
        name: 'Account A',
        type: 'ASSET',
        currency: USD,
        allowNegativeBalance: true,
        initialBalance: Money.create(50000n, USD).getValue(),
      },
      'acc-A'
    ).getValue();

    const accB = Account.create(
      {
        code: '1010-B',
        name: 'Account B',
        type: 'ASSET',
        currency: USD,
        allowNegativeBalance: true,
        initialBalance: Money.create(50000n, USD).getValue(),
      },
      'acc-B'
    ).getValue();

    await repo.saveAccount(accA);
    await repo.saveAccount(accB);

    const initialTotal = accA.balance.amount + accB.balance.amount;
    expect(initialTotal).toBe(100000n);

    const promises: Promise<unknown>[] = [];
    for (let i = 0; i < 50; i++) {
      const isEven = i % 2 === 0;
      const fromAcc = isEven ? 'acc-A' : 'acc-B';
      const toAcc = isEven ? 'acc-B' : 'acc-A';

      promises.push(
        useCase.execute({
          idempotencyKey: `concurrent-tx-${i}`,
          description: `Concurrent transfer #${i}`,
          entries: [
            { accountId: fromAcc, direction: 'CREDIT', amount: '1000', currency: 'USD' },
            { accountId: toAcc, direction: 'DEBIT', amount: '1000', currency: 'USD' },
          ],
        })
      );
    }

    const results = await Promise.all(promises);
    expect(results.length).toBe(50);

    for (const res of results as { isSuccess: boolean }[]) {
      expect(res.isSuccess).toBe(true);
    }

    const finalAccA = (await repo.findAccountById('acc-A'))!;
    const finalAccB = (await repo.findAccountById('acc-B'))!;

    const finalTotal = finalAccA.balance.amount + finalAccB.balance.amount;
    expect(finalTotal).toBe(initialTotal);
    expect(finalAccA.balance.amount).toBe(50000n);
    expect(finalAccB.balance.amount).toBe(50000n);
  });

  it('should prevent Double-Spend attack when 10 concurrent withdrawals exceed account balance', async () => {
    const repo = new SimulatedPostgresRepository();
    const idempStore = new MemoryIdempotencyStore();
    const uow = new SimulatedUnitOfWork(repo, idempStore);
    const useCase = new PostTransactionUseCase(uow, idempStore);

    // User A has $100.00 (10,000 cents), overdraft prohibited
    await repo.saveAccount(
      Account.create(
        {
          code: '2010-A',
          name: 'User A Wallet',
          type: 'LIABILITY',
          currency: USD,
          allowNegativeBalance: false,
          initialBalance: Money.create(10000n, USD).getValue(),
        },
        'wallet-a'
      ).getValue()
    );

    await repo.saveAccount(
      Account.create(
        {
          code: '2010-B',
          name: 'User B Wallet',
          type: 'LIABILITY',
          currency: USD,
          allowNegativeBalance: false,
          initialBalance: Money.create(0n, USD).getValue(),
        },
        'wallet-b'
      ).getValue()
    );

    // Fire 10 simultaneous $20.00 withdrawals (total $200.00 attempted against $100.00 balance)
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        useCase.execute({
          idempotencyKey: `double-spend-${idx}`,
          description: `Concurrent withdrawal #${idx}`,
          entries: [
            { accountId: 'wallet-a', direction: 'DEBIT', amount: '2000', currency: 'USD' },
            { accountId: 'wallet-b', direction: 'CREDIT', amount: '2000', currency: 'USD' },
          ],
        })
      )
    );

    const successes = results.filter((r) => r.isSuccess);
    const failures = results.filter((r) => r.isFailure);

    expect(successes.length).toBe(5);
    expect(failures.length).toBe(5);

    const finalA = (await repo.findAccountById('wallet-a'))!;
    const finalB = (await repo.findAccountById('wallet-b'))!;
    expect(finalA.balance.amount).toBe(0n);
    expect(finalB.balance.amount).toBe(10000n);
  });

  it('should allow only one reversal under 5 concurrent reversal requests on the same transaction', async () => {
    const repo = new SimulatedPostgresRepository();
    const idempStore = new MemoryIdempotencyStore();
    const uow = new SimulatedUnitOfWork(repo, idempStore);
    const postUseCase = new PostTransactionUseCase(uow, idempStore);
    const reverseUseCase = new ReverseTransactionUseCase(uow, idempStore);

    await repo.saveAccount(
      Account.create(
        {
          code: '2010-A',
          name: 'Wallet A',
          type: 'LIABILITY',
          currency: USD,
          initialBalance: Money.create(10000n, USD).getValue(),
        },
        'wallet-a'
      ).getValue()
    );
    await repo.saveAccount(
      Account.create(
        {
          code: '2010-B',
          name: 'Wallet B',
          type: 'LIABILITY',
          currency: USD,
          initialBalance: Money.create(0n, USD).getValue(),
        },
        'wallet-b'
      ).getValue()
    );

    const posted = await postUseCase.execute({
      idempotencyKey: 'tx-to-reverse-concurrent',
      description: 'Transfer $50',
      entries: [
        { accountId: 'wallet-a', direction: 'DEBIT', amount: '5000', currency: 'USD' },
        { accountId: 'wallet-b', direction: 'CREDIT', amount: '5000', currency: 'USD' },
      ],
    });
    const txId = posted.getValue().transactionId;

    const revResults = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        reverseUseCase.execute({
          transactionId: txId,
          reversalIdempotencyKey: `concurrent-rev-${idx}`,
          reason: `Concurrent reversal ${idx}`,
        })
      )
    );

    expect(revResults.filter((r) => r.isSuccess).length).toBe(1);
    expect(revResults.filter((r) => r.isFailure).length).toBe(4);
    expect((await repo.findAccountById('wallet-a'))!.balance.amount).toBe(10000n);
    expect((await repo.findAccountById('wallet-b'))!.balance.amount).toBe(0n);
  });
});
