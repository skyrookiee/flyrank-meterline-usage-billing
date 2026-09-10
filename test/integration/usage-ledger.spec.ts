import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { UsageLedger } from '../../src/metering/usage-ledger';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                   
  
                                                                                           
                                                                                         
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

                                                            
const PERIOD_START = new Date('2026-10-15T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-15T00:00:00.000Z');

const FINGERPRINT = 'a3f1c0d2e4b6a8f0d2c4e6a8b0d2f4c6e8a0b2c4d6e8f0a2b4c6d8e0f2a4b6c8';

describe('the usage ledger', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let ledger: UsageLedger;
  let tenantId: string;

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
    ledger = service.app.get(UsageLedger);

    tenantId = await createTenant('Ledger Co', 'ledger-co');
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-MTR-01 records one event and reports that it inserted it', async () => {
    const outcome = await record(tenantId, 'order-9f2c', FINGERPRINT, 2000000);

    expect(outcome.outcome).toBe('inserted');

    const row = await rowOf(tenantId, 'order-9f2c');

    expect(row?.['idempotency_key']).toBe('order-9f2c');
    expect(row?.['request_fingerprint']).toBe(FINGERPRINT);
    expect(row?.['usage_dimension']).toBe('api_call');
    expect(row?.['usage_type']).toBe('api_call');
    expect(row?.['quantity']).toBe(1);
    expect(row?.['cost_nano']).toBe(2000000);
    expect(row?.['provider']).toBe('internal');
    expect(row?.['provider_request_id']).toBeNull();
    expect(row?.['pricing_version']).toBe('v1');
    expect(row?.['usage_detail']).toBeNull();
    expect(await countOf(tenantId)).toBe(1);
  });

  it('binds the event to the subscription period rather than the calendar month', async () => {
    const owner = await createTenant('Period Co', 'period-co');
    await record(owner, 'period-bound', 'fp-period', 2000000);

    const row = await rowOf(owner, 'period-bound');

    expect(new Date(String(row?.['period_start'])).toISOString()).toBe(PERIOD_START.toISOString());
    expect(new Date(String(row?.['period_end'])).toISOString()).toBe(PERIOD_END.toISOString());
    expect(new Date(String(row?.['period_start'])).getTime()).toBeLessThan(
      new Date(String(row?.['period_end'])).getTime(),
    );
    expect(new Date(String(row?.['created_at'])).getUTCDate()).not.toBe(
      new Date(String(row?.['period_start'])).getUTCDate(),
    );
  });

  it("stores the first caller's response beside the event", async () => {
    const owner = await createTenant('Response Co', 'response-co');
    const outcome = await record(owner, 'with-response', 'fp-response', 2000000);
    const row = await rowOf(owner, 'with-response');
    const snapshot = JSON.parse(String(row?.['response_snapshot'])) as {
      usageEvent: { id: string; createdAt: string };
    };

    expect(outcome.event.id).toBe(snapshot.usageEvent.id);
    expect(snapshot.usageEvent.createdAt).toBe(outcome.event.createdAt.toISOString());
  });

  it('IT-MTR-02 writes no second event for the same key, and says the row was already present', async () => {
    const owner = await createTenant('Repeat Co', 'repeat-co');
    const first = await record(owner, 'repeat-1', 'fp-repeat', 2000000);
    const before = await rowOf(owner, 'repeat-1');

    const second = await record(owner, 'repeat-1', 'fp-repeat', 2000000);
    const after = await rowOf(owner, 'repeat-1');

    expect(first.outcome).toBe('inserted');
    expect(second.outcome).toBe('already present');
    expect(second.event.id).toBe(first.event.id);
    expect(after).toEqual(before);
    expect(await countOf(owner)).toBe(1);
  });

  it('is refused by the unique index rather than by application logic', async () => {
    const failure = await application
      .query(
        `INSERT INTO usage_events (
           tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
           quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
           provider, pricing_version
         )
         VALUES ($1, $2, 'fp-direct', 'api_call', 'api_call', 1, 1, $3, $4, null, '"{}"'::jsonb, 'internal', 'v1')`,
        [tenantId, 'order-9f2c', PERIOD_START, PERIOD_END],
      )
      .then(() => undefined)
      .catch((error: Error) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(failure?.message).toContain('usage_events_tenant_idempotency_key');
    expect(await countOf(tenantId)).toBe(1);
  });

  it('leaves the recorded event untouched when a correction is attempted', async () => {
    const before = await rowOf(tenantId, 'order-9f2c');

    const attempt = await record(tenantId, 'order-9f2c', 'fp-corrected', 999999);

    expect(attempt.outcome).toBe('already present');
    expect(await rowOf(tenantId, 'order-9f2c')).toEqual(before);
    expect(await countOf(tenantId)).toBe(1);
  });

  it('records a correction as a second, compensating event', async () => {
    await record(tenantId, 'order-9f2c-correction', 'fp-correction', 999999);

    const rows = await application.query(
      'SELECT idempotency_key, cost_nano FROM usage_events WHERE tenant_id = $1 ORDER BY created_at, id',
      [tenantId],
    );

    expect(rows.rowCount).toBe(2);
    expect(rows.rows.map((row) => row['idempotency_key'])).toContain('order-9f2c');
    expect(rows.rows.map((row) => row['idempotency_key'])).toContain('order-9f2c-correction');
  });

  it("does not let one tenant reach another tenant's event", async () => {
    const otherTenant = await createTenant('Other Co', 'other-co');

    const found = await ledger.find(otherTenant, 'order-9f2c');
    expect(found).toBeUndefined();

    const outcome = await record(otherTenant, 'order-9f2c', 'fp-other', 2000000);

    expect(outcome.outcome).toBe('inserted');
    expect(outcome.event.tenantId).toBe(otherTenant);
    expect((await rowOf(tenantId, 'order-9f2c'))?.['request_fingerprint']).toBe(FINGERPRINT);
  });

  it("writes nothing when the event breaks the schema's rules", async () => {
    const isolated = await createTenant('Broken Co', 'broken-co');
    const before = await countOf(isolated);

    await expect(record(isolated, 'a'.repeat(256), 'fp-long', 2000000)).rejects.toThrow();
    await expect(record(isolated, 'negative-cost', 'fp-negative', -1)).rejects.toThrow();

    expect(await countOf(isolated)).toBe(before);
  });

  it('sums the committed usage of one dimension in one period', async () => {
    const summed = await createTenant('Summed Co', 'summed-co-one');
    await record(summed, 'sum-1', 'fp-sum-1', 2000000);
    await record(summed, 'sum-2', 'fp-sum-2', 3000000);

    const totals = await ledger.committedUsage(summed, 'api_call', PERIOD_START);

    expect(totals.quantity).toBe(2);
    expect(totals.costNano).toBe(5000000);
  });

  it('excludes another dimension, another period and another tenant from that sum', async () => {
    const summed = await createTenant('Summed Co', 'summed-co-two');
    const untouched = await createTenant('Untouched Co', 'untouched-co');
    await record(summed, 'sum-1', 'fp-sum-1', 2000000);

    expect((await ledger.committedUsage(summed, 'ai_token', PERIOD_START)).quantity).toBe(0);
    expect((await ledger.committedUsage(summed, 'api_call', PERIOD_END)).quantity).toBe(0);
    expect((await ledger.committedUsage(untouched, 'api_call', PERIOD_START)).quantity).toBe(0);
  });

  it('sums the usage of every dimension in one period', async () => {
    const summed = await createTenant('Summed Co', 'summed-co-three');
    await record(summed, 'period-1', 'fp-period-1', 2000000);
    await record(summed, 'period-2', 'fp-period-2', 2000000);

    const perDimension = await ledger.periodUsage(summed, PERIOD_START);

    expect(perDimension).toEqual([{ dimension: 'api_call', quantity: 2, costNano: 4000000 }]);
    expect(await ledger.periodUsage(summed, PERIOD_END)).toEqual([]);
  });

  it('holds a cost beyond the safe integer range without truncating it', async () => {
    const owner = await createTenant('Wide Co', 'wide-co');
    const beyond = String(Number.MAX_SAFE_INTEGER + 1);

    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version
       )
       VALUES ($1, 'wide-1', 'fp-wide', 'api_call', 'api_call', 1, $2::bigint, $3, $4, null, '"{}"'::jsonb, 'internal', 'v1')`,
      [owner, beyond, PERIOD_START, PERIOD_END],
    );

    const stored = await application.query(
      'SELECT cost_nano::text AS cost FROM usage_events WHERE tenant_id = $1 AND idempotency_key = $2',
      [owner, 'wide-1'],
    );

    expect(stored.rows[0]?.['cost']).toBe(beyond);
  });

  it('reports a store that cannot be reached without naming it', async () => {
    await service.database.close();

    const failure = await record(tenantId, 'no-store', 'fp-no-store', 2000000)
      .then(() => undefined)
      .catch((error: Error) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(failure?.message).not.toContain('127.0.0.1');
    expect(failure?.message).not.toContain('postgresql://');
    expect(failure?.message).not.toContain('password');

    const readiness = await request(server).get('/health/ready');
    expect(readiness.status).toBe(503);
  });

  async function record(
    owner: string,
    key: string,
    fingerprint: string,
    costNano: number,
  ): Promise<Awaited<ReturnType<UsageLedger['record']>>> {
    return ledger.record(
      {
        tenantId: owner,
        idempotencyKey: key,
        requestFingerprint: fingerprint,
        costNano,
        pricingVersion: 'v1',
        dimension: 'api_call',
        quantity: 1,
        provider: 'internal',
        providerRequestId: null,
        usageDetail: null,
      },
      (identity) => ({
        usageEvent: { id: identity.id, createdAt: identity.createdAt.toISOString() },
      }),
    );
  }

  async function rowOf(owner: string, key: string): Promise<Record<string, unknown> | undefined> {
    const rows = await application.query(
      'SELECT * FROM usage_events WHERE tenant_id = $1 AND idempotency_key = $2',
      [owner, key],
    );
    return rows.rows[0];
  }

  async function countOf(owner: string): Promise<number> {
    const rows = await application.query(
      'SELECT count(*)::int AS count FROM usage_events WHERE tenant_id = $1',
      [owner],
    );
    return Number(rows.rows[0]?.['count']);
  }

  async function createTenant(name: string, slug: string): Promise<string> {
    const tenant = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, slug],
    );
    const id = String(tenant.rows[0]?.['id']);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', $2, $3)`,
      [id, PERIOD_START, PERIOD_END],
    );
    return id;
  }
});
