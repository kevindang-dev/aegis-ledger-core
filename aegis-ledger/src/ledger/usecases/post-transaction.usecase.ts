import { randomUUID, createHash } from 'crypto';
import { Result } from '../../common/domain/result.js';
import { IUnitOfWork } from './ports/unit-of-work.port.js';
import { IIdempotencyStore } from './ports/idempotency-store.port.js';
import { PostTransactionInput, PostTransactionOutput, TransactionEntryOutput } from './dtos/post-transaction.dto.js';
import { Currency } from '../domain/value-objects/currency.vo.js';
import { Money } from '../domain/value-objects/money.vo.js';
import { Entry } from '../domain/entities/entry.entity.js';
import { Transaction } from '../domain/entities/transaction.entity.js';
import {
  AccountNotFoundError,
  AccountFrozenError,
  DuplicateTransactionError,
  IdempotencyConflictError,
  ConcurrentIdempotencyRequestError,
  ValidationDomainError,
} from '../domain/exceptions/ledger.exceptions.js';

export class PostTransactionUseCase {
  constructor(
    private readonly unitOfWork: IUnitOfWork,
    private readonly idempotencyStore: IIdempotencyStore
  ) {}

  private computeRequestHash(input: PostTransactionInput): string {
    const canonicalPayload = {
      description: input.description.trim(),
      entries: input.entries.map((e) => ({
        accountId: e.accountId.trim(),
        direction: e.direction,
        amount: e.amount.trim(),
        currency: e.currency.trim().toUpperCase(),
        description: e.description?.trim() ?? null,
      })),
    };
    return createHash('sha256').update(JSON.stringify(canonicalPayload)).digest('hex');
  }

  public async execute(input: PostTransactionInput): Promise<Result<PostTransactionOutput, Error>> {
    const requestHash = this.computeRequestHash(input);

    // 1. Idempotency Check & Lock Acquisition
    const acquireResult = await this.idempotencyStore.acquire(input.idempotencyKey, requestHash);
    if (acquireResult === 'EXISTS') {
      const existing = await this.idempotencyStore.get(input.idempotencyKey);
      if (!existing) {
        return Result.fail(new ConcurrentIdempotencyRequestError(input.idempotencyKey));
      }
      if (existing.requestHash !== requestHash) {
        return Result.fail(new IdempotencyConflictError(input.idempotencyKey));
      }
      if (existing.status === 'COMPLETED' && existing.responsePayload) {
        return Result.ok(existing.responsePayload as PostTransactionOutput);
      }
      if (existing.status === 'PROCESSING') {
        return Result.fail(new ConcurrentIdempotencyRequestError(input.idempotencyKey));
      }
      return Result.fail(new DuplicateTransactionError(input.idempotencyKey));
    }

    try {
      const txId = randomUUID();

      // 2. Build Domain Entries & Verify Amounts
      const entries: Entry[] = [];
      for (let i = 0; i < input.entries.length; i++) {
        const rawEntry = input.entries[i]!;
        const currencyRes = Currency.create(rawEntry.currency);
        if (currencyRes.isFailure) {
          await this.safeFailIdempotency(input.idempotencyKey, currencyRes.getError().message);
          return Result.fail(currencyRes.getError());
        }

        const moneyRes = Money.create(rawEntry.amount, currencyRes.getValue());
        if (moneyRes.isFailure) {
          await this.safeFailIdempotency(input.idempotencyKey, moneyRes.getError().message);
          return Result.fail(moneyRes.getError());
        }

        const entryRes = Entry.create(
          {
            transactionId: txId,
            accountId: rawEntry.accountId,
            direction: rawEntry.direction,
            amount: moneyRes.getValue(),
            sequence: i,
            description: rawEntry.description,
          },
          randomUUID()
        );

        if (entryRes.isFailure) {
          await this.safeFailIdempotency(input.idempotencyKey, entryRes.getError().message);
          return Result.fail(entryRes.getError());
        }

        entries.push(entryRes.getValue());
      }

      // 3. Construct Transaction Aggregate & Invariants Check (Sum of Debits == Sum of Credits)
      const txResult = Transaction.create(
        {
          idempotencyKey: input.idempotencyKey,
          description: input.description,
          entries,
          type: 'STANDARD',
          status: 'DRAFT',
        },
        txId
      );

      if (txResult.isFailure) {
        await this.safeFailIdempotency(input.idempotencyKey, txResult.getError().message);
        return Result.fail(txResult.getError());
      }

      const transaction = txResult.getValue();

      // 4. Atomic Execution inside Unit of Work with Canonical Lock Ordering
      const output = await this.unitOfWork.execute(async ({ ledgerRepo, idempotencyStore }) => {
        // Collect distinct account IDs and sort them deterministically to PREVENT DEADLOCKS
        const uniqueAccountIds = Array.from(new Set(entries.map((e) => e.accountId))).sort();

        // Pessimistic Locking: SELECT ... FOR UPDATE ordered by account ID
        const lockedAccounts = await ledgerRepo.findAccountsByIds(uniqueAccountIds, true);
        const accountMap = new Map(lockedAccounts.map((acc) => [acc.id, acc]));

        // Validate existence and status of every referenced account
        for (const accountId of uniqueAccountIds) {
          const acc = accountMap.get(accountId);
          if (!acc) {
            throw new AccountNotFoundError(accountId);
          }
          if (acc.status !== 'ACTIVE') {
            throw new AccountFrozenError(accountId);
          }
        }

        // Apply ledger entries sequentially to update balances & check constraints
        for (const entry of transaction.entries) {
          const acc = accountMap.get(entry.accountId)!;
          const applyRes = acc.applyEntry(entry);
          if (applyRes.isFailure) {
            throw applyRes.getError();
          }
        }

        // Post transaction (seals transaction)
        const postRes = transaction.post();
        if (postRes.isFailure) {
          throw postRes.getError();
        }

        // Persist: Append-Only Transaction & Entries + Update Account Balances
        await ledgerRepo.saveTransaction(transaction);
        for (const accountId of uniqueAccountIds) {
          const acc = accountMap.get(accountId)!;
          await ledgerRepo.updateAccountBalance(acc);
        }

        const formattedEntries: TransactionEntryOutput[] = transaction.entries.map((e) => ({
          id: e.id,
          accountId: e.accountId,
          direction: e.direction,
          amount: e.amount.amount.toString(),
          currency: e.amount.currency.code,
          sequence: e.sequence,
          description: e.description,
        }));

        const finalOutput: PostTransactionOutput = {
          transactionId: transaction.id,
          idempotencyKey: transaction.idempotencyKey,
          status: 'POSTED',
          type: transaction.type,
          description: transaction.description,
          postedAt: transaction.postedAt!.toISOString(),
          entries: formattedEntries,
        };

        // 5. Complete Idempotency record atomically within the same DB transaction
        await idempotencyStore.complete(input.idempotencyKey, finalOutput, transaction.id);

        return finalOutput;
      });

      return Result.ok(output);
    } catch (error) {
      const mappedErr = this.mapDatabaseError(error as Error, input.idempotencyKey);
      await this.safeFailIdempotency(input.idempotencyKey, mappedErr.message);
      return Result.fail(mappedErr);
    }
  }

  private async safeFailIdempotency(key: string, reason: string): Promise<void> {
    try {
      await this.idempotencyStore.fail(key, reason);
    } catch {
      // Preserve original domain/execution error if idempotency fail update errors out
    }
  }

  private mapDatabaseError(err: Error, idempotencyKey: string): Error {
    const pgCode = (err as { code?: string }).code;
    if (pgCode === '23505') {
      return new DuplicateTransactionError(idempotencyKey);
    }
    if (pgCode === '22P02') {
      return new ValidationDomainError(`Invalid identifier syntax: ${err.message}`);
    }
    return err;
  }
}
