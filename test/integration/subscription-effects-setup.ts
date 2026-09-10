   
                                                                    
  
                                                                                          
                                                  
   

import type { Server } from 'node:http';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { AccessTokenService } from '../../src/identity/access-token';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { signEvent } from '../helpers/signed-event';
import { WEBHOOK_SECRET } from '../helpers/signed-event';
import request from 'supertest';
import {
  SIGNING_SECRET,
  PRICE,
  LIFETIME,
  MIGRATIONS,
  PERIOD_START,
  PERIOD_END,
} from './subscription-effects-fixtures';
import type { SubscriptionRow } from './subscription-effects-fixtures';

export let service: RunningService;
export let server: Server;
export let database: TestDatabase;
export let application: DatabaseClient;
export let sequence = 0;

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
      STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
      STRIPE_PLAN_PRICE_ID_PRO: PRICE,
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

export async function createTenant(
  planCode = 'free',
  periodStart: Date = PERIOD_START,
  periodEnd: Date = PERIOD_END,
): Promise<string> {
  sequence += 1;
  const tenant = await application.query(
    "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
    [`Effect Co ${sequence}`, `effect-co-${sequence}`],
  );
  const id = String(tenant.rows[0]?.['id']);
  await application.query(
    `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
     VALUES ($1, $2, 'active', $3, $4)`,
    [id, planCode, periodStart, periodEnd],
  );
  return id;
}

                                                                         
export async function usage(
  tenantId: string,
  count: number,
  periodStart: Date,
  periodEnd: Date,
): Promise<void> {
  await application.query(
    `INSERT INTO usage_events (
       tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
       quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
       provider, pricing_version, created_at
     )
     SELECT $1, 'split-' || series, 'split-fingerprint-' || series, 'api_call', 'api_call', 1,
            2000000, $2, $3, null, '"{}"'::jsonb, 'internal', 'v1',
            $2::timestamptz + series * interval '1 millisecond'
     FROM generate_series(1, $4::int) AS series`,
    [tenantId, periodStart, periodEnd, count],
  );
}

export async function subscriptionOf(tenantId: string): Promise<SubscriptionRow> {
  const answer = await application.query('SELECT * FROM subscriptions WHERE tenant_id = $1', [
    tenantId,
  ]);
  const row = answer.rows[0];
  if (row === undefined) {
    throw new Error('the subscription was not found.');
  }
  return row as unknown as SubscriptionRow;
}

export async function outcomeOf(eventId: string): Promise<string | undefined> {
  const answer = await application.query(
    'SELECT outcome FROM provider_events WHERE provider_event_id = $1',
    [eventId],
  );
  const outcome = answer.rows[0]?.['outcome'];
  return typeof outcome === 'string' ? outcome : undefined;
}

export async function deliver(body: string): Promise<request.Response> {
  const timestamp = Math.floor(Date.now() / 1000);
  return request(server)
    .post('/v1/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('Stripe-Signature', signEvent(WEBHOOK_SECRET, timestamp, body))
    .send(body);
}

export function checkoutCompleted(
  eventId: string,
  customerId: string,
  subscriptionId: string,
  priceId: string,
  metadata: Record<string, string>,
  bounds?: { readonly start: number; readonly end: number },
): string {
  return JSON.stringify({
    id: eventId,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_a1b2c3',
        customer: customerId,
        subscription: subscriptionId,
        line_items: [{ price: priceId, quantity: 1 }],
        metadata,
        ...(bounds === undefined
          ? {}
          : { current_period_start: bounds.start, current_period_end: bounds.end }),
      },
    },
  });
}

export function subscriptionChanged(
  eventId: string,
  subscriptionId: string,
  customerId: string,
  fields: Record<string, unknown>,
): string {
  return JSON.stringify({
    id: eventId,
    type: 'subscription.updated',
    data: {
      object: { id: subscriptionId, customer: customerId, ...fields },
    },
  });
}

export function subscriptionDeleted(
  eventId: string,
  subscriptionId: string,
  customerId: string,
): string {
  return JSON.stringify({
    id: eventId,
    type: 'subscription.deleted',
    data: { object: { id: subscriptionId, customer: customerId } },
  });
}

                                                                        
export function tokenFor(tenantId: string): string {
  const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, { now: () => new Date() }).issue(
    '11111111-1111-4111-8111-111111111111',
    tenantId,
    'owner',
  );
  return issued.token;
}
