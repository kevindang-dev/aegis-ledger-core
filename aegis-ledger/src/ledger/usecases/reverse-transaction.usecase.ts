import { randomUUID, createHash } from 'crypto';
import { Result } from '../../common/domain/result.js';
import { IUnitOfWork } from './ports/unit-of-work.port.js';
import { IIdempotencyStore } from './ports/idempotency-store.port.js';
import { ReverseTransactionInput, ReverseTransactionOutput } from './dtos/reverse-transaction.dto.js';
import {
  AccountNotFoundError,
  ConcurrentIdempotencyRequestError,
  DuplicateTransactionError,
  IdempotencyConflictError,
  TransactionNotFoundError,
  ValidationDomainError,
} from '../domain/exceptions/ledger.exceptions.js';

export class ReverseTransactionUseCase {
  constructor(
    private readonly unitOfWork: IUnitOfWork,
    private readonly idempotencyStore: IIdempotencyStore
  ) {}

  private computeRequestHash(input: ReverseTransactionInput): string {
    const canonicalPayload = {
      transactionId: input.transactionId.trim(),
      reason: input.reason.trim(),
    };
    return createHash('sha256').update(JSON.stringify(canonicalPayload)).digest('hex');
  }

  public async execute(input: ReverseTransactionInput): Promise<Result<ReverseTransactionOutput, Error>> {
    const requestHash = this.computeRequestHash(input);

    const acquireResult = await this.idempotencyStore.acquire(input.reversalIdempotencyKey, requestHash);
    if (acquireResult === 'EXISTS') {
      const existing = await this.idempotencyStore.get(input.reversalIdempotencyKey);
      if (!existing) {
        return Result.fail(new ConcurrentIdempotencyRequestError(input.reversalIdempotencyKey));
      }
      if (existing.requestHash !== requestHash) {
        return Result.fail(new IdempotencyConflictError(input.reversalIdempotencyKey));
      }
      if (existing.status === 'COMPLETED' && existing.responsePayload) {
        return Result.ok(existing.responsePayload as ReverseTransactionOutput);
      }
      if (existing.status === 'PROCESSING') {
        return Result.fail(new ConcurrentIdempotencyRequestError(input.reversalIdempotencyKey));
      }
      return Result.fail(new DuplicateTransactionError(input.reversalIdempotencyKey));
    }

    try {
      const output = await this.unitOfWork.execute(async ({ ledgerRepo, idempotencyStore }) => {
        // Lock original transaction row FOR UPDATE to serialize concurrent reversals
        const origTx = await ledgerRepo.findTransactionById(input.transactionId, true);
        if (!origTx) {
          throw new TransactionNotFoundError(input.transactionId);
        }

        const reversalId = randomUUID();
        const reversalResult = origTx.createReversal(
          reversalId,
          input.reversalIdempotencyKey,
          input.reason,
          () => randomUUID()
        );
        if (reversalResult.isFailure) {
          throw reversalResult.getError();
        }

        const reversalTx = reversalResult.getValue();

        // Lock accounts in deterministic ascending order to prevent deadlocks
        const accountIds = Array.from(new Set(reversalTx.entries.map((e) => e.accountId))).sort();
        const accounts = await ledgerRepo.findAccountsByIds(accountIds, true);
        const accountMap = new Map(accounts.map((a) => [a.id, a]));

        // Apply reversal entries
        for (const entry of reversalTx.entries) {
          const acc = accountMap.get(entry.accountId);
          if (!acc) {
            throw new AccountNotFoundError(entry.accountId);
          }
          const applyRes = acc.applyEntry(entry);
          if (applyRes.isFailure) {
            throw applyRes.getError();
          }
        }

        // Post reversal
        const postRes = reversalTx.post();
        if (postRes.isFailure) {
          throw postRes.getError();
        }

        // Persist BOTH updated original transaction status (REVERSED) and new append-only reversal transaction
        await ledgerRepo.saveTransaction(origTx);
        await ledgerRepo.saveTransaction(reversalTx);
        for (const accountId of accountIds) {
          const acc = accountMap.get(accountId)!;
          await ledgerRepo.updateAccountBalance(acc);
        }

        const resultOutput: ReverseTransactionOutput = {
          reversalTransactionId: reversalTx.id,
          originalTransactionId: origTx.id,
          idempotencyKey: reversalTx.idempotencyKey,
          status: 'POSTED',
          type: 'REVERSAL',
          description: reversalTx.description,
          postedAt: reversalTx.postedAt!.toISOString(),
        };

        await idempotencyStore.complete(input.reversalIdempotencyKey, resultOutput, reversalTx.id);
        return resultOutput;
      });

      return Result.ok(output);
    } catch (err) {
      const mappedErr = this.mapDatabaseError(err as Error, input.reversalIdempotencyKey);
      try {
        await this.idempotencyStore.fail(input.reversalIdempotencyKey, mappedErr.message);
      } catch {
        // Ignore secondary idempotency update failure
      }
      return Result.fail(mappedErr);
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
