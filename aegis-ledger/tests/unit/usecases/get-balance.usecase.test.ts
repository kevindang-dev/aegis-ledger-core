import { describe, it, expect, beforeEach } from 'vitest';
import { GetAccountBalanceUseCase } from '../../../src/ledger/usecases/get-balance.usecase.js';
import { CreateAccountUseCase } from '../../../src/ledger/usecases/create-account.usecase.js';
import { ListAccountsUseCase } from '../../../src/ledger/usecases/list-accounts.usecase.js';
import { ListTransactionsUseCase } from '../../../src/ledger/usecases/list-transactions.usecase.js';
import { ILedgerRepository, LedgerTotals } from '../../../src/ledger/usecases/ports/ledger-repository.port.js';
import { Account } from '../../../src/ledger/domain/entities/account.entity.js';
import { Transaction } from '../../../src/ledger/domain/entities/transaction.entity.js';
import { Entry } from '../../../src/ledger/domain/entities/entry.entity.js';
import { Currency } from '../../../src/ledger/domain/value-objects/currency.vo.js';
import { Money } from '../../../src/ledger/domain/value-objects/money.vo.js';
import {
  AccountNotFoundError,
  DuplicateAccountCodeError,
} from '../../../src/ledger/domain/exceptions/ledger.exceptions.js';

class InMemoryReadLedgerRepository implements ILedgerRepository {
  public accounts = new Map<string, Account>();
  public transactions = new Map<string, Transaction>();

  async findAccountById(id: string): Promise<Account | null> {
    return this.accounts.get(id) ?? null;
  }
  async findAccountByCode(code: string): Promise<Account | null> {
    for (const acc of this.accounts.values()) {
      if (acc.code === code.toUpperCase()) return acc;
    }
    return null;
  }
  async findAccountsByIds(ids: string[]): Promise<Account[]> {
    return ids.map((id) => this.accounts.get(id)).filter((a): a is Account => Boolean(a));
  }
  async listAccounts(): Promise<Account[]> {
    return Array.from(this.accounts.values());
  }
  async saveAccount(account: Account): Promise<void> {
    this.accounts.set(account.id, account);
  }
  async updateAccountBalance(account: Account): Promise<void> {
    this.accounts.set(account.id, account);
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
}

describe('GetAccountBalanceUseCase & Account/Transaction Query UseCases', () => {
  let repo: InMemoryReadLedgerRepository;
  let getBalanceUseCase: GetAccountBalanceUseCase;
  let createAccountUseCase: CreateAccountUseCase;
  let listAccountsUseCase: ListAccountsUseCase;
  let listTransactionsUseCase: ListTransactionsUseCase;
  const USD = Currency.USD();

  beforeEach(async () => {
    repo = new InMemoryReadLedgerRepository();
    getBalanceUseCase = new GetAccountBalanceUseCase(repo);
    createAccountUseCase = new CreateAccountUseCase(repo);
    listAccountsUseCase = new ListAccountsUseCase(repo);
    listTransactionsUseCase = new ListTransactionsUseCase(repo);

    await repo.saveAccount(
      Account.create(
        {
          code: '1010',
          name: 'Treasury Cash',
          type: 'ASSET',
          currency: USD,
          initialBalance: Money.create(25050n, USD).getValue(),
          version: 3,
        },
        'acc-1010'
      ).getValue()
    );
  });

  it('should return formatted balance and metadata for existing account', async () => {
    const res = await getBalanceUseCase.execute({ accountId: 'acc-1010' });
    expect(res.isSuccess).toBe(true);

    const out = res.getValue();
    expect(out.accountId).toBe('acc-1010');
    expect(out.code).toBe('1010');
    expect(out.balanceMinorUnits).toBe('25050');
    expect(out.balanceFormatted).toBe('250.50');
    expect(out.currency).toBe('USD');
    expect(out.version).toBe(3);
  });

  it('should return AccountNotFoundError for unknown account', async () => {
    const res = await getBalanceUseCase.execute({ accountId: 'missing-acc' });
    expect(res.isFailure).toBe(true);
    expect(res.getError()).toBeInstanceOf(AccountNotFoundError);
  });

  it('should create a new account and reject duplicate account codes', async () => {
    const created = await createAccountUseCase.execute({
      code: '2010',
      name: 'User A Wallet',
      type: 'LIABILITY',
      currency: 'USD',
      initialBalance: '10000',
    });
    expect(created.isSuccess).toBe(true);
    expect(created.getValue().balanceFormatted).toBe('100.00');

    const duplicate = await createAccountUseCase.execute({
      code: '2010',
      name: 'Duplicate Code',
      type: 'LIABILITY',
      currency: 'USD',
    });
    expect(duplicate.isFailure).toBe(true);
    expect(duplicate.getError()).toBeInstanceOf(DuplicateAccountCodeError);
  });

  it('should list accounts with balanced ledger totals and list transactions with entries', async () => {
    const e1 = Entry.create(
      {
        transactionId: 'tx-1',
        accountId: 'acc-1010',
        direction: 'DEBIT',
        amount: Money.create(5000n, USD).getValue(),
        sequence: 0,
      },
      'e-1'
    ).getValue();
    const e2 = Entry.create(
      {
        transactionId: 'tx-1',
        accountId: 'acc-other',
        direction: 'CREDIT',
        amount: Money.create(5000n, USD).getValue(),
        sequence: 1,
      },
      'e-2'
    ).getValue();
    const tx = Transaction.create(
      {
        idempotencyKey: 'k-1',
        description: 'Balanced entry',
        entries: [e1, e2],
        status: 'POSTED',
        postedAt: new Date(),
      },
      'tx-1'
    ).getValue();
    await repo.saveTransaction(tx);

    const accountsRes = await listAccountsUseCase.execute();
    expect(accountsRes.isSuccess).toBe(true);
    expect(accountsRes.getValue().accounts.length).toBe(1);
    expect(accountsRes.getValue().totalDebits).toBe('5000');
    expect(accountsRes.getValue().totalCredits).toBe('5000');
    expect(accountsRes.getValue().isBalanced).toBe(true);

    const txRes = await listTransactionsUseCase.execute({ limit: 10 });
    expect(txRes.isSuccess).toBe(true);
    expect(txRes.getValue().count).toBe(1);
    expect(txRes.getValue().transactions[0]?.entries.length).toBe(2);
    expect(txRes.getValue().transactions[0]?.isReversed).toBe(false);
  });
});
