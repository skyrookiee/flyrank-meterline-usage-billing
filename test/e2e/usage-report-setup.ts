   
                                                            
  
                                                                                          
                                                  
   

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
import { SIGNING_SECRET, MIGRATIONS, PASSWORD } from './usage-report-fixtures';
import type { SessionBody } from './usage-report-fixtures';

export let service: RunningService;
export let server: Server;
export let database: TestDatabase;
export let application: DatabaseClient;
export let first: SessionBody;
export let second: SessionBody;
export let over: SessionBody;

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

  first = await register('report-one@example.com', 'Report One Co');
  second = await register('report-two@example.com', 'Report Two Co');
  over = await register('report-over@example.com', 'Report Over Co');

  await application.query(
    `INSERT INTO usage_events (
       tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
       quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
       provider, pricing_version, created_at
     )
     SELECT $1, 'over-' || series, 'fingerprint-over-' || series, 'api_call', 'api_call', 2000,
            4000000000, s.current_period_start, s.current_period_end, null, '"{}"'::jsonb,
            'internal', 'v1', now()
     FROM subscriptions s, generate_series(1, 1) AS series
     WHERE s.tenant_id = $1`,
    [over.tenant.id],
  );
}

export async function stopFixture(): Promise<void> {
  await service?.app.close().catch(() => undefined);
  await application?.close().catch(() => undefined);
  database?.stop();
}

                                                                                    
export async function counts(): Promise<Record<string, number>> {
  const tables = ['usage_events', 'subscriptions', 'usage_rollups'];
  const answer: Record<string, number> = {};
  for (const table of tables) {
    const rows = await application.query(`SELECT count(*) AS count FROM ${table}`);
    answer[table] = Number(rows.rows[0]?.['count']);
  }
  return answer;
}

                                                              
export async function register(address: string, name: string): Promise<SessionBody> {
  const response = await request(server)
    .post('/v1/auth/register')
    .send({ email: address, password: PASSWORD, tenantName: name });
  if (response.status !== 201) {
    throw new Error(`the tenant was not registered: ${response.status} ${response.text}`);
  }
  return response.body as SessionBody;
}
