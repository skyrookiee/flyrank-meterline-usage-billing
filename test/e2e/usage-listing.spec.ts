import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                         
  
                                                                                          
                                                                                             
                                                       
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';

interface SessionBody {
  readonly accessToken: string;
  readonly user: { readonly id: string; readonly email: string };
  readonly tenant: { readonly id: string; readonly name: string; readonly slug: string };
  readonly subscription: {
    readonly planCode: string;
    readonly currentPeriodStart: string;
    readonly currentPeriodEnd: string;
  };
}

interface ListingItem {
  readonly id: string;
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly costUsd: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly idempotencyKey: string;
  readonly createdAt: string;
}

interface ListingBody {
  readonly items: readonly ListingItem[];
  readonly nextCursor?: string;
  readonly hasMore: boolean;
}

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: {
      readonly fields?: readonly { readonly field: string; readonly reason: string }[];
    };
  };
}

describe('the usage event listing', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let session: SessionBody;

  beforeAll(async () => {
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

    session = (await register('Listing Co', 'listing@example.com')).body as SessionBody;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-JRN-05 lists the events back, follows the cursor, and keeps other tenants out', async () => {
    for (const key of ['order-1', 'order-2', 'order-3']) {
      const metered = await request(server)
        .post('/v1/meter')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .set('Idempotency-Key', key)
        .send({ metadata: { order: key } });
      expect(metered.status).toBe(201);
    }

    const first = await list(session.accessToken, 'limit=2');
    const firstBody = first.body as ListingBody;

    console.log('the first page of the listing', firstBody);

    expect(first.status).toBe(200);
    expect(firstBody.items).toHaveLength(2);
    expect(firstBody.hasMore).toBe(true);
    expect(firstBody.nextCursor).toEqual(expect.any(String));

    for (const item of firstBody.items) {
      expect(item.id).toEqual(expect.any(String));
      expect(item.dimension).toBe('api_call');
      expect(item.quantity).toBe(1);
      expect(item.costNano).toBe(2000000);
      expect(item.costUsd).toBe('0.002000');
      expect(item.periodStart).toBe(session.subscription.currentPeriodStart);
      expect(item.periodEnd).toBe(session.subscription.currentPeriodEnd);
      expect(item.idempotencyKey).toEqual(expect.any(String));
      expect(item.createdAt).toEqual(expect.any(String));
    }

    const ordered = firstBody.items.map((item) => [item.createdAt, item.id]);
    expect(ordered).toEqual([...ordered].sort().reverse());

    const second = await list(
      session.accessToken,
      `limit=2&cursor=${encodeURIComponent(firstBody.nextCursor ?? '')}`,
    );
    const secondBody = second.body as ListingBody;

    console.log('the second page of the listing', secondBody);

    expect(second.status).toBe(200);
    expect(secondBody.items).toHaveLength(1);
    expect(secondBody.hasMore).toBe(false);
    expect(secondBody.nextCursor).toBeUndefined();

    const firstIds = firstBody.items.map((item) => item.id);
    const secondIds = secondBody.items.map((item) => item.id);
    for (const id of firstIds) {
      expect(secondIds).not.toContain(id);
    }
    expect(new Set([...firstIds, ...secondIds]).size).toBe(3);

    const stored = await application.query('SELECT id FROM usage_events WHERE tenant_id = $1', [
      session.tenant.id,
    ]);
    expect(stored.rows).toHaveLength(3);

                                                                                    
    const other = (await register('Other Co', 'other@example.com')).body as SessionBody;
    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${other.accessToken}`)
      .set('Idempotency-Key', 'other-order-1')
      .send({});
    expect(metered.status).toBe(201);

    const again = (await list(session.accessToken, 'limit=100')).body as ListingBody;
    expect(again.items).toHaveLength(3);
    expect(again.items.map((item) => item.id)).toEqual([...firstIds, ...secondIds]);
    expect(JSON.stringify(again)).not.toContain('other-order-1');
  });

  it('E2E-RPT-08 reads one event by identifier and refuses what it must', async () => {
    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('Idempotency-Key', 'single-event-1')
      .send({});
    expect(metered.status).toBe(201);

    const listed = (await list(session.accessToken, 'limit=100')).body as ListingBody;
    const identifier = listed.items[0]?.id ?? '';

    const found = await one(session.accessToken, identifier);
    const item = found.body as ListingItem;

    console.log('the event read by identifier', item);

    expect(found.status).toBe(200);
    expect(item.id).toBe(identifier);
    expect(item.dimension).toBe('api_call');
    expect(item.costNano).toBe(2000000);
    expect(item.costUsd).toBe('0.002000');

                                                        
    const other = (await register('Single Other Co', 'single-other@example.com'))
      .body as SessionBody;
    const crossed = await one(other.accessToken, identifier);
    const crossedBody = crossed.body as FailureBody;

    console.log("the answer to another customer's event identifier", crossedBody);

    expect(crossed.status).toBe(404);
    expect(crossedBody.error.code).toBe('NOT_FOUND');

                                                                         
    const malformed = await one(session.accessToken, 'not-an-identifier');
    const malformedBody = malformed.body as FailureBody;

    console.log('the answer to a malformed identifier', malformedBody);

    expect(malformed.status).toBe(400);
    expect(malformedBody.error.code).toBe('VALIDATION_ERROR');
    expect(malformedBody.error.details?.fields?.map((field) => field.field)).toContain('eventId');

                                                                       
    const anonymous = await request(server).get(`/v1/usage/events/${identifier}`);
    expect(anonymous.status).toBe(401);
  });

  function list(accessToken: string, query: string): request.Test {
    const call = request(server).get('/v1/usage/events');
    call.set('Authorization', `Bearer ${accessToken}`);
    call.query(Object.fromEntries(new URLSearchParams(query)));
    return call;
  }

  function one(accessToken: string, eventId: string): request.Test {
    return request(server)
      .get(`/v1/usage/events/${eventId}`)
      .set('Authorization', `Bearer ${accessToken}`);
  }

  async function register(tenantName: string, email: string): Promise<request.Response> {
    return request(server)
      .post('/v1/auth/register')
      .send({ email, password: PASSWORD, tenantName });
  }
});
