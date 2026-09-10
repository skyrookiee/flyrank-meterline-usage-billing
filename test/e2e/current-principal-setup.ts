   
                                                                 
  
                                                                                          
                                                  
   

import type { Server } from 'node:http';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import request from 'supertest';
import { SIGNING_SECRET, MIGRATIONS, PASSWORD } from './current-principal-fixtures';
import type { SessionBody, StoredRow } from './current-principal-fixtures';

export let service: RunningService;
export let server: Server;
export let database: TestDatabase;
export let application: DatabaseClient;
export let session: SessionBody;
export let other: SessionBody;
export let credentialBefore: string;

export async function startFixture(): Promise<void> {
  database = startTestDatabase();
  application = new DatabaseClient({
    url: database.url,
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
      DATABASE_URL: database.url,
      DATABASE_STATEMENT_TIMEOUT_MS: '15000',
      MIGRATIONS_DIR: MIGRATIONS,
    },
    exit: jest.fn(),
  });
  server = service.app.getHttpServer() as Server;

  const registration = await request(server)
    .post('/v1/auth/register')
    .send({ email: 'principal@example.com', password: PASSWORD, tenantName: 'Principal Co' });
  session = registration.body as SessionBody;

  const second = await request(server)
    .post('/v1/auth/register')
    .send({ email: 'other@example.com', password: PASSWORD, tenantName: 'Other Co' });
  other = second.body as SessionBody;

  const stored = await application.query('SELECT password_hash FROM users WHERE id = $1', [
    session.user.id,
  ]);
  credentialBefore = String(stored.rows[0]?.['password_hash']);
}

export async function stopFixture(): Promise<void> {
  await service?.app.close().catch(() => undefined);
  await application?.close().catch(() => undefined);
  database?.stop();
}

export async function storedRow(): Promise<StoredRow> {
  const answer = await application.query(
    `SELECT u.id AS user_id, u.email, u.role, u.tenant_id AS user_tenant_id,
            t.name AS tenant_name, t.slug AS tenant_slug, t.status AS tenant_status,
            s.plan_code, s.status AS subscription_status,
            s.current_period_start, s.current_period_end, s.cancel_at_period_end,
            s.tenant_id AS subscription_tenant_id
     FROM users u
     JOIN tenants t ON t.id = u.tenant_id
     JOIN subscriptions s ON s.tenant_id = u.tenant_id
     WHERE u.id = $1`,
    [session.user.id],
  );

  return answer.rows[0] as unknown as StoredRow;
}
