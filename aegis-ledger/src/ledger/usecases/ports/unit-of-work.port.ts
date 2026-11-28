import { ILedgerRepository } from './ledger-repository.port.js';
import { IIdempotencyStore } from './idempotency-store.port.js';

export interface UnitOfWorkRepositories {
  ledgerRepo: ILedgerRepository;
  idempotencyStore: IIdempotencyStore;
}

export interface IUnitOfWork {
  execute<T>(work: (repositories: UnitOfWorkRepositories) => Promise<T>): Promise<T>;
}
