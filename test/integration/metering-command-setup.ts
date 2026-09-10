   
                                                                
  
                                                                                          
                                                  
   

import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { costApiCalls } from '../../src/costing/cost-engine';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { MeteringCommand } from '../../src/metering/metering-command';
import type { MeteringRequest } from '../../src/metering/metering-command';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { SIGNING_SECRET, MIGRATIONS, PERIOD_START, PERIOD_END } from './metering-command-fixtures';

export let service: RunningService;
export let database: TestDatabase;
export let application: DatabaseClient;
export let command: MeteringCommand;

export async function startFixture(): Promise<void> {
  database = startTestDatabase();
  application = new DatabaseClient({
    url: database.url,
    maxConnections: 8,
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
  command = service.app.get(MeteringCommand);
}

export async function stopFixture(): Promise<void> {
  await service?.app.close().catch(() => undefined);
  await application?.close().catch(() => undefined);
  database?.stop();
}

export function request(owner: string, key: string, fingerprint: string): MeteringRequest {
  return {
    tenantId: owner,
    idempotencyKey: key,
    requestFingerprint: fingerprint,
    billable: { kind: 'api_call' },
    work: () =>
      Promise.resolve({
        quantity: 1,
        detail: null,
        provider: 'internal',
        providerRequestId: null,
      }),
    price: (prices, outcome) => costApiCalls(outcome.quantity, prices),
    answer: (parts) => ({
      usageEvent: parts.usageEvent,
      usage: { apiCall: parts.usage.apiCall, aiToken: parts.usage.aiToken },
    }),
  };
}

                                        
export async function eventsOf(owner: string): Promise<readonly unknown[]> {
  const answer = await application.query(
    'SELECT id FROM usage_events WHERE tenant_id = $1 ORDER BY created_at, id',
    [owner],
  );
  return answer.rows;
}

                                                      
export async function committedCalls(owner: string): Promise<number> {
  const answer = await application.query(
    `SELECT SUM(quantity) AS quantity FROM usage_events
       WHERE tenant_id = $1 AND usage_dimension = 'api_call' AND period_start = $2`,
    [owner, PERIOD_START],
  );
  return Number(answer.rows[0]?.['quantity'] ?? 0);
}

export async function insertEvent(
  owner: string,
  key: string,
  dimension: string,
  quantity: number,
  costNano: number,
  periodStart: Date,
  periodEnd: Date,
): Promise<void> {
  await application.query(
    `INSERT INTO usage_events (
       tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
       quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
       provider, pricing_version
     )
     VALUES ($1, $2, $3, $4::text::usage_dimension, $4::text::usage_type, $5, $6, $7, $8, null,
             '"{}"'::jsonb, 'internal', 'v1')`,
    [owner, key, `fingerprint-${key}`, dimension, quantity, costNano, periodStart, periodEnd],
  );
}

                                                                 
export async function insertCalls(owner: string, count: number, prefix: string): Promise<void> {
  await application.query(
    `INSERT INTO usage_events (
       tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
       quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
       provider, pricing_version
     )
     SELECT $1, $2 || '-' || series, 'fingerprint-' || series, 'api_call', 'api_call', 1,
            2000000, $3, $4, null, '"{}"'::jsonb, 'internal', 'v1'
     FROM generate_series(1, $5) AS series`,
    [owner, prefix, PERIOD_START, PERIOD_END, count],
  );
}

export async function createTenant(
  name: string,
  slug: string,
  planCode: string,
  status: string,
  periodStart: Date = PERIOD_START,
  periodEnd: Date = PERIOD_END,
): Promise<string> {
  const tenant = await application.query(
    "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
    [name, slug],
  );
  const id = String(tenant.rows[0]?.['id']);
  await application.query(
    `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, planCode, status, periodStart, periodEnd],
  );
  return id;
}

                                                                         
export async function failureOf(work: () => Promise<unknown>): Promise<unknown> {
  try {
    await work();
    return undefined;
  } catch (error) {
    return error;
  }
}
