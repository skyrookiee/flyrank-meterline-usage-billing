   
                                                            
  
                                                                                          
                                                  
   

import type { Server } from 'node:http';
import { join } from 'node:path';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { SIGNING_SECRET, projectRoot, MIGRATIONS } from './registration-fixtures';

export let service: RunningService;
export let server: Server;
export let database: TestDatabase;
export let admin: DatabaseClient;
export let application: DatabaseClient;
export let applicationUrl: string;

export async function startFixture(): Promise<void> {
  database = startTestDatabase();
  admin = new DatabaseClient({
    url: database.url,
    maxConnections: 2,
    statementTimeoutMs: 30_000,
  });

  await admin.query('CREATE DATABASE meterline_it_db_23_register');
  applicationUrl = database.url.replace(/\/[^/]*$/, '/meterline_it_db_23_register');
  application = new DatabaseClient({
    url: applicationUrl,
    maxConnections: 4,
    statementTimeoutMs: 30_000,
  });
  await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

  const port = await reserveFreePort();
  service = await startService({
    env: {
      JWT_SECRET: SIGNING_SECRET,
      STRIPE_PROTOCOL: 'http',
      PAYMENT_PROVIDER: 'mock',
      STRIPE_HOST: 'localhost',
      STRIPE_PORT: '9100',
      STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
      STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
      STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
      PUBLIC_BASE_URL: 'http://localhost:3200',
      PORT: String(port),
      NODE_ENV: 'test',
      DATABASE_URL: applicationUrl,
      DATABASE_STATEMENT_TIMEOUT_MS: '15000',
      MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
    },
    exit: jest.fn(),
  });
  server = service.app.getHttpServer() as Server;
}

export async function stopFixture(): Promise<void> {
  await service?.app.close().catch(() => undefined);
  await application?.close().catch(() => undefined);
  await admin?.close().catch(() => undefined);
  database?.stop();
}
