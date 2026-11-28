import { DomainError } from '../../../common/errors/domain-error.base.js';

export class UnbalancedTransactionError extends DomainError {
  public readonly code = 'UNBALANCED_TRANSACTION';
  constructor(totalDebit: bigint, totalCredit: bigint, currency: string) {
    super(
      `Double-entry invariant violated: Total Debits (${totalDebit}) must equal Total Credits (${totalCredit}) for currency ${currency}. Net imbalance: ${totalDebit - totalCredit}`
    );
  }
}

export class InsufficientFundsError extends DomainError {
  public readonly code = 'INSUFFICIENT_FUNDS';
  constructor(accountId: string, currentBalance: bigint, attemptedDebit: bigint) {
    super(
      `Account ${accountId} has insufficient funds. Current balance: ${currentBalance}, attempted debit: ${attemptedDebit}`
    );
  }
}

export class AccountFrozenError extends DomainError {
  public readonly code = 'ACCOUNT_FROZEN';
  constructor(accountId: string) {
    super(`Account ${accountId} is frozen or closed. Financial mutations are prohibited.`);
  }
}

export class AccountNotFoundError extends DomainError {
  public readonly code = 'ACCOUNT_NOT_FOUND';
  constructor(accountId: string) {
    super(`Account not found with ID: ${accountId}`);
  }
}

export class DuplicateTransactionError extends DomainError {
  public readonly code = 'DUPLICATE_TRANSACTION_IDEMPOTENCY';
  constructor(idempotencyKey: string) {
    super(`Transaction with idempotency key "${idempotencyKey}" has already been processed.`);
  }
}

export class InvalidEntryError extends DomainError {
  public readonly code = 'INVALID_ENTRY';
  constructor(message: string) {
    super(`Invalid ledger entry: ${message}`);
  }
}

export class TransactionAlreadyPostedError extends DomainError {
  public readonly code = 'TRANSACTION_ALREADY_POSTED';
  constructor(transactionId: string) {
    super(`Transaction ${transactionId} has already been posted and is sealed/immutable.`);
  }
}

export class CurrencyMismatchError extends DomainError {
  public readonly code = 'CURRENCY_MISMATCH';
  constructor(expected: string, received: string) {
    super(`Currency mismatch (mismatched currencies): expected ${expected}, but received ${received}. Multi-currency entries must balance per currency.`);
  }
}

export class ValidationDomainError extends DomainError {
  public readonly code = 'VALIDATION_ERROR';
  constructor(message: string) {
    super(message);
  }
}

export class IdempotencyConflictError extends DomainError {
  public readonly code = 'IDEMPOTENCY_CONFLICT';
  constructor(idempotencyKey: string) {
    super(`Idempotency key "${idempotencyKey}" was already used with a different request payload.`);
  }
}

export class ConcurrentIdempotencyRequestError extends DomainError {
  public readonly code = 'IDEMPOTENCY_IN_PROGRESS';
  constructor(idempotencyKey: string) {
    super(`Concurrent request in progress for idempotency key: ${idempotencyKey}`);
  }
}

export class TransactionNotFoundError extends DomainError {
  public readonly code = 'TRANSACTION_NOT_FOUND';
  constructor(transactionId: string) {
    super(`Transaction not found with ID: ${transactionId}`);
  }
}

export class TransactionAlreadyReversedError extends DomainError {
  public readonly code = 'TRANSACTION_ALREADY_REVERSED';
  constructor(transactionId: string) {
    super(`Transaction ${transactionId} has already been reversed and cannot be reversed again.`);
  }
}

export class CannotReverseReversalError extends DomainError {
  public readonly code = 'CANNOT_REVERSE_REVERSAL';
  constructor(transactionId: string) {
    super(`Transaction ${transactionId} is itself a REVERSAL entry and cannot be reversed.`);
  }
}

export class DuplicateAccountCodeError extends DomainError {
  public readonly code = 'DUPLICATE_ACCOUNT_CODE';
  constructor(code: string) {
    super(`Account with code "${code}" already exists.`);
  }
}
