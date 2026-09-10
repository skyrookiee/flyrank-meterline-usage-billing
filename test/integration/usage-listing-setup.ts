   
                                                             
  
                                                                                          
                                                  
   

import type { Server } from 'node:http';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { AccessTokenService } from '../../src/identity/access-token';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import request from 'supertest';
import {
  SIGNING_SECRET,
  LIFETIME,
  MIGRATIONS,
  PERIOD_START,
  PERIOD_END,
  MINUTE,
  TestClock,
} from './usage-listing-fixtures';

export let service: RunningService;
export let server: Server;
export let database: TestDatabase;
export let application: DatabaseClient;
export let reads: ReadLayer;
export let tenants = 0;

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
  reads = service.app.get(ReadLayer);
}

export async function stopFixture(): Promise<void> {
  await service?.app.close().catch(() => undefined);
  await application?.close().catch(() => undefined);
  database?.stop();
}

                                                             
export function list(token: string, query?: string): request.Test {
  const call = request(server).get('/v1/usage/events');
  call.set('Authorization', `Bearer ${token}`);
  if (query !== undefined) {
    call.query(Object.fromEntries(new URLSearchParams(query)));
  }
  return call;
}

                                                                         
export function one(token: string, eventId: string): request.Test {
  return request(server).get(`/v1/usage/events/${eventId}`).set('Authorization', `Bearer ${token}`);
}

                                               
export async function countEvents(owner: string): Promise<number> {
  const answer = await application.query(
    'SELECT count(*)::int AS total FROM usage_events WHERE tenant_id = $1',
    [owner],
  );
  return Number(answer.rows[0]?.['total']);
}

                                                                              
export function tokenFor(tenantId: string): string {
  const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, new TestClock(new Date())).issue(
    '11111111-1111-4111-8111-111111111111',
    tenantId,
    'owner',
  );
  return issued.token;
}

export async function createTenant(name: string): Promise<string> {
  tenants += 1;
  const tenant = await application.query(
    "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
    [name, `listing-${tenants}-${Date.now()}`],
  );
  const id = String(tenant.rows[0]?.['id']);
  await application.query(
    `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
     VALUES ($1, 'free', 'active', $2, $3)`,
    [id, PERIOD_START, PERIOD_END],
  );
  return id;
}

                                                         
export async function recordEvents(
  owner: string,
  prefix: string,
  count: number,
  from: Date,
): Promise<string[]> {
  const identifiers: string[] = [];
  for (let index = 0; index < count; index += 1) {
    identifiers.push(
      await recordEvent(owner, `${prefix}-${index}`, new Date(from.getTime() + index * MINUTE)),
    );
  }
  return identifiers;
}

export async function recordEvent(owner: string, key: string, createdAt: Date): Promise<string> {
  const written = await application.query(
    `INSERT INTO usage_events (
       tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
       quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
       provider, pricing_version, created_at
     )
     VALUES ($1, $2, $3, 'api_call', 'api_call', 1, 2000000, $4, $5, null,
             '"{}"'::jsonb, 'internal', 'v1', $6)
     RETURNING id`,
    [owner, key, `fingerprint-${key}`, PERIOD_START, PERIOD_END, createdAt],
  );
  return String(written.rows[0]?.['id']);
}
