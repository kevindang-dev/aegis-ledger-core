import { Result } from '../../common/domain/result.js';
import { ILedgerRepository } from './ports/ledger-repository.port.js';
import {
  ListTransactionsInput,
  ListTransactionsOutput,
  TransactionSummaryOutput,
} from './dtos/list-transactions.dto.js';

export class ListTransactionsUseCase {
  constructor(private readonly ledgerRepository: ILedgerRepository) {}

  public async execute(input: ListTransactionsInput = {}): Promise<Result<ListTransactionsOutput, Error>> {
    try {
      const requestedLimit = input.limit ?? 50;
      const clampedLimit = Math.max(1, Math.min(200, Math.floor(requestedLimit)));

      const transactions = await this.ledgerRepository.listTransactions(clampedLimit);

      const formatted: TransactionSummaryOutput[] = transactions.map((tx) => ({
        transactionId: tx.id,
        idempotencyKey: tx.idempotencyKey,
        type: tx.type,
        status: tx.status,
        isReversed: tx.status === 'REVERSED',
        reversesTransactionId: tx.reversesTransactionId,
        description: tx.description,
        postedAt: tx.postedAt?.toISOString(),
        createdAt: tx.createdAt.toISOString(),
        entries: tx.entries.map((e) => ({
          id: e.id,
          accountId: e.accountId,
          direction: e.direction,
          amount: e.amount.amount.toString(),
          currency: e.amount.currency.code,
          sequence: e.sequence,
          description: e.description,
        })),
      }));

      return Result.ok({
        transactions: formatted,
        count: formatted.length,
      });
    } catch (err) {
      return Result.fail(err as Error);
    }
  }
}
