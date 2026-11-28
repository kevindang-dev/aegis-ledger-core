import pg from 'pg';
import { IUnitOfWork, UnitOfWorkRepositories } from '../../usecases/ports/unit-of-work.port.js';
import { PostgresLedgerRepository } from './postgres-ledger.repository.js';
import { PostgresIdempotencyRepository } from './postgres-idempotency.repository.js';

export class PostgresUnitOfWork implements IUnitOfWork {
  constructor(
    private readonly pool: pg.Pool,
    private readonly lockTimeoutMs: number = 5000
  ) {}

  public async execute<T>(
    work: (repositories: UnitOfWorkRepositories) => Promise<T>
  ): Promise<T> {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      const safeLockTimeout = Math.max(100, Math.floor(this.lockTimeoutMs));
      await client.query(`SET LOCAL lock_timeout = '${safeLockTimeout}ms'`);

      const ledgerRepo = new PostgresLedgerRepository(client);
      const idempotencyStore = new PostgresIdempotencyRepository(client);
      const result = await work({ ledgerRepo, idempotencyStore });

      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackErr) {
        console.error('[PostgresUnitOfWork] Rollback error:', rollbackErr);
      }
      throw error;
    } finally {
      client.release();
    }
  }
}
