import { TransactionEntryOutput } from './post-transaction.dto.js';

export interface ListTransactionsInput {
  limit?: number | undefined;
}

export interface TransactionSummaryOutput {
  transactionId: string;
  idempotencyKey: string;
  type: 'STANDARD' | 'REVERSAL';
  status: 'DRAFT' | 'POSTED' | 'REVERSED';
  isReversed: boolean;
  reversesTransactionId?: string | undefined;
  description: string;
  postedAt?: string | undefined;
  createdAt: string;
  entries: TransactionEntryOutput[];
}

export interface ListTransactionsOutput {
  transactions: TransactionSummaryOutput[];
  count: number;
}
