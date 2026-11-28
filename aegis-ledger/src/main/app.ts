import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import sensible from '@fastify/sensible';
import pg from 'pg';
import { PostgresPool } from '../ledger/infrastructure/database/postgres-pool.js';
import { PostgresLedgerRepository } from '../ledger/infrastructure/persistence/postgres-ledger.repository.js';
import { PostgresUnitOfWork } from '../ledger/infrastructure/persistence/postgres-unit-of-work.js';
import { PostgresIdempotencyRepository } from '../ledger/infrastructure/persistence/postgres-idempotency.repository.js';
import { PostTransactionUseCase } from '../ledger/usecases/post-transaction.usecase.js';
import { ReverseTransactionUseCase } from '../ledger/usecases/reverse-transaction.usecase.js';
import { GetAccountBalanceUseCase } from '../ledger/usecases/get-balance.usecase.js';
import { CreateAccountUseCase } from '../ledger/usecases/create-account.usecase.js';
import { ListAccountsUseCase } from '../ledger/usecases/list-accounts.usecase.js';
import { ListTransactionsUseCase } from '../ledger/usecases/list-transactions.usecase.js';
import { TransactionController } from '../ledger/delivery/http/transaction.controller.js';
import { createTransactionRouter } from '../ledger/delivery/http/transaction.router.js';
import { EnvConfig } from './config/env.config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AppDependencies {
  pool?: pg.Pool;
}

export function buildApp(config: EnvConfig, dependencies: AppDependencies = {}): FastifyInstance {
  const app = fastify({
    logger: {
      level: config.LOG_LEVEL,
    },
  });

  // Register Global Middlewares
  app.register(cors, { origin: true });
  app.register(sensible);

  // Database Connection Pool
  const pool =
    dependencies.pool ??
    PostgresPool.initialize({
      connectionString: config.DATABASE_URL,
      host: config.DB_HOST,
      port: config.DB_PORT,
      user: config.DB_USER,
      password: config.DB_PASSWORD,
      database: config.DB_NAME,
      max: config.DB_POOL_MAX,
      idleTimeoutMillis: config.DB_IDLE_TIMEOUT_MS,
      statementTimeout: config.DB_STATEMENT_TIMEOUT_MS,
    });

  // Health Check Endpoint with Real PostgreSQL Connectivity Probe
  app.get('/health', async (_request, reply) => {
    const start = Date.now();
    try {
      await pool.query('SELECT 1');
      return reply.status(200).send({
        status: 'healthy',
        database: 'connected',
        latencyMs: Date.now() - start,
        timestamp: new Date().toISOString(),
        service: 'aegis-ledger',
        version: '1.0.0',
      });
    } catch (err) {
      return reply.status(503).send({
        status: 'unhealthy',
        database: 'disconnected',
        error: (err as Error).message,
        latencyMs: Date.now() - start,
        timestamp: new Date().toISOString(),
        service: 'aegis-ledger',
        version: '1.0.0',
      });
    }
  });

  // Interactive Workbench Static Delivery (/ and /workbench)
  const publicDir = path.resolve(__dirname, '../../public');
  const sendStaticFile = async (fileName: string, contentType: string, reply: import('fastify').FastifyReply) => {
    try {
      const content = await fs.readFile(path.join(publicDir, fileName), 'utf8');
      return reply.type(contentType).send(content);
    } catch {
      return reply.status(404).send({ error: `Workbench asset not found: ${fileName}` });
    }
  };

  app.get('/', async (_req, reply) => sendStaticFile('index.html', 'text/html; charset=utf-8', reply));
  app.get('/workbench', async (_req, reply) => sendStaticFile('index.html', 'text/html; charset=utf-8', reply));
  app.get('/workbench/styles.css', async (_req, reply) => sendStaticFile('styles.css', 'text/css; charset=utf-8', reply));
  app.get('/workbench/app.js', async (_req, reply) => sendStaticFile('app.js', 'application/javascript; charset=utf-8', reply));

  // Composition Root: Dependency Injection Wiring
  const ledgerRepository = new PostgresLedgerRepository(pool);
  const unitOfWork = new PostgresUnitOfWork(pool, config.PESSIMISTIC_LOCK_TIMEOUT_MS);
  const idempotencyStore = new PostgresIdempotencyRepository(pool);

  const postTransactionUseCase = new PostTransactionUseCase(unitOfWork, idempotencyStore);
  const reverseTransactionUseCase = new ReverseTransactionUseCase(unitOfWork, idempotencyStore);
  const getAccountBalanceUseCase = new GetAccountBalanceUseCase(ledgerRepository);
  const createAccountUseCase = new CreateAccountUseCase(ledgerRepository);
  const listAccountsUseCase = new ListAccountsUseCase(ledgerRepository);
  const listTransactionsUseCase = new ListTransactionsUseCase(ledgerRepository);

  const transactionController = new TransactionController(
    postTransactionUseCase,
    reverseTransactionUseCase,
    getAccountBalanceUseCase,
    createAccountUseCase,
    listAccountsUseCase,
    listTransactionsUseCase
  );

  // Register API Routes under both /v1 and /api/v1 prefixes
  app.register(createTransactionRouter(transactionController), { prefix: '/v1' });
  app.register(createTransactionRouter(transactionController), { prefix: '/api/v1' });

  return app;
}
