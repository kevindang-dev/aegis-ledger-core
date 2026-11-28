import pg from 'pg';
import { ILedgerRepository, LedgerTotals, CurrencyTotals } from '../../usecases/ports/ledger-repository.port.js';
import { Account, AccountType, AccountStatus } from '../../domain/entities/account.entity.js';
import { Transaction, TransactionStatus, TransactionType } from '../../domain/entities/transaction.entity.js';
import { Entry, EntryDirection } from '../../domain/entities/entry.entity.js';
import { Currency } from '../../domain/value-objects/currency.vo.js';
import { Money } from '../../domain/value-objects/money.vo.js';

interface AccountRow {
  id: string;
  code: string;
  name: string;
  type: string;
  currency: string;
  balance: string; // BIGINT returned as string by pg
  status: string;
  allow_negative_balance: boolean;
  version: number;
  created_at: Date;
  updated_at: Date;
}

interface TransactionRow {
  id: string;
  idempotency_key: string;
  type: string;
  status: string;
  description: string;
  reverses_transaction_id: string | null;
  posted_at: Date | null;
  created_at: Date;
}

interface EntryRow {
  id: string;
  transaction_id: string;
  account_id: string;
  direction: string;
  amount: string; // BIGINT returned as string by pg
  currency?: string;
  sequence: number;
  description: string | null;
  created_at: Date;
}

interface CurrencyTotalRow {
  currency: string;
  total_debits: string;
  total_credits: string;
}

export class PostgresLedgerRepository implements ILedgerRepository {
  constructor(private readonly client: pg.PoolClient | pg.Pool) {}

  public async findAccountById(id: string, lock: boolean = false): Promise<Account | null> {
    const query = `
      SELECT id, code, name, type, currency, balance, status, allow_negative_balance, version, created_at, updated_at
      FROM accounts
      WHERE id = $1
      ${lock ? 'FOR UPDATE' : ''}
    `;

    const res = await this.client.query<AccountRow>(query, [id]);
    if (res.rows.length === 0) {
      return null;
    }

    return this.mapToAccountEntity(res.rows[0]!);
  }

  public async findAccountByCode(code: string): Promise<Account | null> {
    const query = `
      SELECT id, code, name, type, currency, balance, status, allow_negative_balance, version, created_at, updated_at
      FROM accounts
      WHERE code = $1
    `;

    const res = await this.client.query<AccountRow>(query, [code.trim().toUpperCase()]);
    if (res.rows.length === 0) {
      return null;
    }

    return this.mapToAccountEntity(res.rows[0]!);
  }

  public async findAccountsByIds(ids: string[], lock: boolean = false): Promise<Account[]> {
    if (ids.length === 0) {
      return [];
    }

    // Sort IDs deterministically in ascending order to prevent deadlocks
    const sortedIds = [...new Set(ids)].sort();

    const query = `
      SELECT id, code, name, type, currency, balance, status, allow_negative_balance, version, created_at, updated_at
      FROM accounts
      WHERE id = ANY($1)
      ORDER BY id ASC
      ${lock ? 'FOR UPDATE' : ''}
    `;

    const res = await this.client.query<AccountRow>(query, [sortedIds]);
    return res.rows.map((row) => this.mapToAccountEntity(row));
  }

  public async listAccounts(): Promise<Account[]> {
    const query = `
      SELECT id, code, name, type, currency, balance, status, allow_negative_balance, version, created_at, updated_at
      FROM accounts
      ORDER BY code ASC, created_at ASC
    `;

    const res = await this.client.query<AccountRow>(query);
    return res.rows.map((row) => this.mapToAccountEntity(row));
  }

  public async saveAccount(account: Account): Promise<void> {
    const query = `
      INSERT INTO accounts (
        id, code, name, type, currency, balance, status, allow_negative_balance, version, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (id) DO UPDATE SET
        code = EXCLUDED.code,
        name = EXCLUDED.name,
        type = EXCLUDED.type,
        currency = EXCLUDED.currency,
        balance = EXCLUDED.balance,
        status = EXCLUDED.status,
        allow_negative_balance = EXCLUDED.allow_negative_balance,
        version = EXCLUDED.version,
        updated_at = EXCLUDED.updated_at
    `;

    await this.client.query(query, [
      account.id,
      account.code,
      account.name,
      account.type,
      account.currency.code,
      account.balance.amount.toString(),
      account.status,
      account.allowNegativeBalance,
      account.version,
      account.createdAt,
      account.updatedAt,
    ]);
  }

  public async updateAccountBalance(account: Account): Promise<void> {
    const query = `
      UPDATE accounts
      SET balance = $1, version = $2, updated_at = $3
      WHERE id = $4
    `;

    const res = await this.client.query(query, [
      account.balance.amount.toString(),
      account.version,
      account.updatedAt,
      account.id,
    ]);

    if (res.rowCount === 0) {
      throw new Error(`Failed to update account balance. Account ${account.id} not found.`);
    }
  }

  public async saveTransaction(transaction: Transaction): Promise<void> {
    // 1. Insert or update Transaction Header status
    const txQuery = `
      INSERT INTO transactions (
        id, idempotency_key, type, status, description, reverses_transaction_id, posted_at, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        posted_at = EXCLUDED.posted_at
    `;

    await this.client.query(txQuery, [
      transaction.id,
      transaction.idempotencyKey,
      transaction.type,
      transaction.status,
      transaction.description,
      transaction.reversesTransactionId ?? null,
      transaction.postedAt ?? null,
      transaction.createdAt,
    ]);

    // 2. Insert Append-Only Entries (Journal Lines)
    for (const entry of transaction.entries) {
      const entryQuery = `
        INSERT INTO entries (
          id, transaction_id, account_id, direction, amount, sequence, description, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO NOTHING
      `;

      await this.client.query(entryQuery, [
        entry.id,
        entry.transactionId,
        entry.accountId,
        entry.direction,
        entry.amount.amount.toString(),
        entry.sequence,
        entry.description ?? null,
        entry.createdAt,
      ]);
    }
  }

  public async findTransactionById(id: string, lock: boolean = false): Promise<Transaction | null> {
    const txRes = await this.client.query<TransactionRow>(
      `SELECT id, idempotency_key, type, status, description, reverses_transaction_id, posted_at, created_at
       FROM transactions WHERE id = $1
       ${lock ? 'FOR UPDATE' : ''}`,
      [id]
    );

    if (txRes.rows.length === 0) {
      return null;
    }

    const txRow = txRes.rows[0]!;

    const entriesRes = await this.client.query<EntryRow>(
      `SELECT e.id, e.transaction_id, e.account_id, e.direction, e.amount, e.sequence, e.description, e.created_at, a.currency
       FROM entries e
       JOIN accounts a ON e.account_id = a.id
       WHERE e.transaction_id = $1
       ORDER BY e.sequence ASC`,
      [id]
    );

    return this.mapToTransactionEntity(txRow, entriesRes.rows);
  }

  public async findTransactionByIdempotencyKey(key: string): Promise<Transaction | null> {
    const txRes = await this.client.query<TransactionRow>(
      `SELECT id FROM transactions WHERE idempotency_key = $1`,
      [key]
    );

    if (txRes.rows.length === 0) {
      return null;
    }

    return this.findTransactionById(txRes.rows[0]!.id);
  }

  public async listTransactions(limit: number = 50): Promise<Transaction[]> {
    const txRes = await this.client.query<TransactionRow>(
      `SELECT id, idempotency_key, type, status, description, reverses_transaction_id, posted_at, created_at
       FROM transactions
       ORDER BY created_at DESC, posted_at DESC NULLS LAST
       LIMIT $1`,
      [limit]
    );

    if (txRes.rows.length === 0) {
      return [];
    }

    const txIds = txRes.rows.map((r) => r.id);
    const entriesRes = await this.client.query<EntryRow>(
      `SELECT e.id, e.transaction_id, e.account_id, e.direction, e.amount, e.sequence, e.description, e.created_at, a.currency
       FROM entries e
       JOIN accounts a ON e.account_id = a.id
       WHERE e.transaction_id = ANY($1)
       ORDER BY e.transaction_id ASC, e.sequence ASC`,
      [txIds]
    );

    const entriesByTx = new Map<string, EntryRow[]>();
    for (const row of entriesRes.rows) {
      const list = entriesByTx.get(row.transaction_id) ?? [];
      list.push(row);
      entriesByTx.set(row.transaction_id, list);
    }

    return txRes.rows.map((txRow) =>
      this.mapToTransactionEntity(txRow, entriesByTx.get(txRow.id) ?? [])
    );
  }

  public async getLedgerTotals(): Promise<LedgerTotals> {
    const res = await this.client.query<CurrencyTotalRow>(
      `SELECT
         a.currency,
         COALESCE(SUM(CASE WHEN e.direction = 'DEBIT' THEN e.amount ELSE 0 END), 0)::TEXT AS total_debits,
         COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE 0 END), 0)::TEXT AS total_credits
       FROM entries e
       JOIN accounts a ON e.account_id = a.id
       GROUP BY a.currency
       ORDER BY a.currency ASC`
    );

    let totalDebits = 0n;
    let totalCredits = 0n;
    const byCurrency: CurrencyTotals[] = [];

    for (const row of res.rows) {
      const debits = BigInt(row.total_debits);
      const credits = BigInt(row.total_credits);
      totalDebits += debits;
      totalCredits += credits;
      byCurrency.push({
        currency: row.currency,
        totalDebits: debits,
        totalCredits: credits,
      });
    }

    return {
      totalDebits,
      totalCredits,
      byCurrency,
    };
  }

  private mapToTransactionEntity(txRow: TransactionRow, entryRows: EntryRow[]): Transaction {
    const entries: Entry[] = [];
    for (const er of entryRows) {
      const currency = Currency.create(er.currency!).getValue();
      const money = Money.create(BigInt(er.amount), currency).getValue();
      const entryRes = Entry.create(
        {
          transactionId: er.transaction_id,
          accountId: er.account_id,
          direction: er.direction as EntryDirection,
          amount: money,
          sequence: er.sequence,
          description: er.description ?? undefined,
          createdAt: er.created_at,
        },
        er.id
      );
      entries.push(entryRes.getValue());
    }

    const tx = Transaction.create(
      {
        idempotencyKey: txRow.idempotency_key,
        description: txRow.description,
        type: txRow.type as TransactionType,
        reversesTransactionId: txRow.reverses_transaction_id ?? undefined,
        entries,
        status: txRow.status as TransactionStatus,
        postedAt: txRow.posted_at ?? undefined,
        createdAt: txRow.created_at,
      },
      txRow.id
    );

    return tx.getValue();
  }

  private mapToAccountEntity(row: AccountRow): Account {
    const currency = Currency.create(row.currency).getValue();
    const balance = Money.create(BigInt(row.balance), currency).getValue();

    const accountRes = Account.create(
      {
        code: row.code,
        name: row.name,
        type: row.type as AccountType,
        currency,
        initialBalance: balance,
        status: row.status as AccountStatus,
        allowNegativeBalance: row.allow_negative_balance,
        version: row.version,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
      row.id
    );

    return accountRes.getValue();
  }
}
