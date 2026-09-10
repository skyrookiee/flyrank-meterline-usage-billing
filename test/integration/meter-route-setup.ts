   
                                                           
  
                                                                                          
                                                  
   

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
import { SIGNING_SECRET, MIGRATIONS, PASSWORD } from './meter-route-fixtures';
import type { SessionBody, MeterBody, FailureBody } from './meter-route-fixtures';

export let service: RunningService;
export let server: Server;
export let database: TestDatabase;
export let application: DatabaseClient;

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
  server = service.app.getHttpServer() as Server;
}

export async function stopFixture(): Promise<void> {
  await service?.app.close().catch(() => undefined);
  await application?.close().catch(() => undefined);
  database?.stop();
}

it("IT-MTR-05 keeps one tenant's key and usage out of another tenant's answer", async () => {
  const first = await register('Isolation One', 'isolation-one@example.com');
  const second = await register('Isolation Two', 'isolation-two@example.com');
  await application.query('UPDATE subscriptions SET plan_code = $2 WHERE tenant_id = $1', [
    second.tenant.id,
    'pro',
  ]);

  const firstCall = await meter(first.accessToken, 'shared-key', { metadata: { order: '9f2c' } });
  const secondCall = await meter(second.accessToken, 'shared-key', {
    metadata: { order: '9f2c' },
  });

  console.log("the first tenant's answer", firstCall.body);
  console.log("the second tenant's answer", secondCall.body);

  expect(firstCall.status).toBe(201);
  expect(secondCall.status).toBe(201);

  const firstEvents = await eventsOf(first.tenant.id);
  const secondEvents = await eventsOf(second.tenant.id);
  expect(firstEvents).toHaveLength(1);
  expect(secondEvents).toHaveLength(1);
  expect(secondEvents[0]?.['tenant_id']).toBe(second.tenant.id);
  expect(firstEvents[0]?.['tenant_id']).toBe(first.tenant.id);
  expect(secondEvents[0]?.['id']).not.toBe(firstEvents[0]?.['id']);

  const firstBody = firstCall.body as MeterBody;
  const secondBody = secondCall.body as MeterBody;
  expect(firstBody.usage.apiCall.used).toBe(1);
  expect(secondBody.usage.apiCall.used).toBe(1);
  expect(firstBody.usage.apiCall.costUsd).toBe('0.002000');
  expect(secondBody.usage.apiCall.costUsd).toBe('0.001000');

  expect(firstCall.text).not.toContain(String(secondEvents[0]?.['id']));
  expect(secondCall.text).not.toContain(String(firstEvents[0]?.['id']));
  expect(firstCall.text).not.toContain('0.001000');
  expect(secondCall.text).not.toContain('0.002000');

  const named = await meter(second.accessToken, 'named-tenant', {
    tenantId: first.tenant.id,
  });
  console.log('the answer to a body that names another tenant', named.body);
  expect(named.status).toBe(400);
  expect((named.body as FailureBody).error.code).toBe('VALIDATION_ERROR');
  expect(await eventsOf(first.tenant.id)).toHaveLength(1);
  expect(await eventsOf(second.tenant.id)).toHaveLength(1);
}, 120_000);

                                                                    
export async function register(tenantName: string, email: string): Promise<SessionBody> {
  const response = await request(server)
    .post('/v1/auth/register')
    .send({ email, password: PASSWORD, tenantName });
  expect(response.status).toBe(201);
  return response.body as SessionBody;
}

export function meter(accessToken: string, key: string, body?: object): request.Test {
  const call = request(server).post('/v1/meter');
  call.set('Authorization', `Bearer ${accessToken}`);
  call.set('Idempotency-Key', key);
  if (body !== undefined) {
    call.send(body);
  }
  return call;
}

                                        
export async function eventsOf(tenantId: string): Promise<readonly Record<string, unknown>[]> {
  const answer = await application.query(
    'SELECT id, tenant_id, idempotency_key, cost_nano FROM usage_events WHERE tenant_id = $1',
    [tenantId],
  );
  return answer.rows;
}

export async function countEvents(): Promise<number> {
  const answer = await application.query('SELECT COUNT(*) AS count FROM usage_events');
  return Number(answer.rows[0]?.['count'] ?? 0);
}

                                        
export async function countEventsOf(tenantId: string): Promise<number> {
  const answer = await application.query(
    'SELECT COUNT(*) AS count FROM usage_events WHERE tenant_id = $1',
    [tenantId],
  );
  return Number(answer.rows[0]?.['count'] ?? 0);
}

   
                                                                                        
  
                                                                                          
                                                           
   
export async function fillCalls(tenantId: string, calls: number, priceNano: number): Promise<void> {
  await application.query(
    `INSERT INTO usage_events (
       tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
       quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
       provider, pricing_version
     )
     SELECT $1, 'filled-' || series, 'fingerprint-filled-' || series, 'api_call', 'api_call', 1,
            $3, s.current_period_start, s.current_period_end, null, '"{}"'::jsonb, 'internal', 'v1'
     FROM generate_series(1, $2::int) AS series
     CROSS JOIN subscriptions s
     WHERE s.tenant_id = $1`,
    [tenantId, calls, priceNano],
  );
}
