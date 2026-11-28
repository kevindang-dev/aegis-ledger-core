import { Account } from '../../domain/entities/account.entity.js';
import { Transaction } from '../../domain/entities/transaction.entity.js';

export interface CurrencyTotals {
  currency: string;
  totalDebits: bigint;
  totalCredits: bigint;
}

export interface LedgerTotals {
  totalDebits: bigint;
  totalCredits: bigint;
  byCurrency: CurrencyTotals[];
}

export interface ILedgerRepository {
  findAccountById(id: string, lock?: boolean): Promise<Account | null>;
  findAccountByCode(code: string): Promise<Account | null>;
  findAccountsByIds(ids: string[], lock?: boolean): Promise<Account[]>;
  listAccounts(): Promise<Account[]>;
  saveAccount(account: Account): Promise<void>;
  updateAccountBalance(account: Account): Promise<void>;
  saveTransaction(transaction: Transaction): Promise<void>;
  findTransactionById(id: string, lock?: boolean): Promise<Transaction | null>;
  findTransactionByIdempotencyKey(key: string): Promise<Transaction | null>;
  listTransactions(limit?: number): Promise<Transaction[]>;
  getLedgerTotals(): Promise<LedgerTotals>;
}
