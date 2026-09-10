import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import type { ServiceError } from '../../src/errors/service-error';
import { UsageLedger } from '../../src/metering/usage-ledger';
import { QuotaService } from '../../src/quota/quota-service';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                         
  
                                                                                           
                                                                                       
                            
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

const TENANT = '22222222-2222-4222-8222-222222222222';

describe('the admission decision', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let ledger: UsageLedger;
  let quota: QuotaService;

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
    quota = service.app.get(QuotaService);
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-QTA-05 admits a request inside the allowance and refuses the one after it', async () => {
    const owner = await createTenant('Boundary Co', 'boundary-co', 'free', 'active');
    await commitCalls(owner, 999);

    const admitted = await quota.admit(owner, { kind: 'api_call' });
    expect(admitted.admitted).toBe(true);

    await commitCalls(owner, 1, 'order-1000');

    const refused = await quota.admit(owner, { kind: 'api_call' });
    expect(refused.admitted).toBe(false);
    const error = refusalOf(refused);
    expect(error.code).toBe('PLAN_LIMIT_EXCEEDED');
    expect(error.details?.dimension).toBe('api_call');
    expect(error.details?.used).toBe(1000);
    expect(error.details?.limit).toBe(1000);
    expect(error.details?.remaining).toBe(0);
    expect(error.details?.reserved).toBe(1);
    expect(error.details?.plan).toBe('free');
    expect(error.details?.upgradeAvailable).toBe(true);
    expect(error.details?.requiredPlan).toBe('pro');
    expect(error.details?.resetAt).toBe(PERIOD_END.toISOString());
  });

  it('IT-QTA-05 refuses an inactive subscription before any dimension is evaluated', async () => {
    const owner = await createTenant('Inactive Co', 'inactive-co', 'free', 'past_due');
    await commitCalls(owner, 1000);

    const outcome = await quota.admit(owner, { kind: 'api_call' });

    const error = refusalOf(outcome);
    expect(error.code).toBe('PLAN_INACTIVE');
    expect(error.details).toEqual({ status: 'past_due', plan: 'free' });
    expect(error.headers).toBeUndefined();
  });

  it('IT-QTA-05 refuses an exhausted allowance on the highest plan with a Retry-After', async () => {
    const owner = await createTenant('Top Plan Co', 'top-plan-co', 'pro', 'active');
    await commitCalls(owner, 50000);

    const outcome = await quota.admit(owner, { kind: 'api_call' });

    const error = refusalOf(outcome);
    expect(error.code).toBe('QUOTA_EXHAUSTED');
    expect(error.details?.plan).toBe('pro');
    expect(error.details?.upgradeAvailable).toBe(false);
    expect(error.details?.requiredPlan).toBeUndefined();
    expect(error.headers?.['Retry-After']).toMatch(/^\d+$/);
  });

  it('IT-QTA-05 refuses a request whose reserved cost exceeds the remaining budget', async () => {
    const owner = await createTenant('Budget Co', 'budget-co', 'pro', 'active');
    await commitTokens(owner, 1, 1999000000);

    const outcome = await quota.admit(owner, {
      kind: 'ai_token',
      estimatedInputTokens: 4000,
      reservedCostNano: 2000000,
    });

    const error = refusalOf(outcome);
    expect(error.code).toBe('BUDGET_EXCEEDED');
    expect(error.details?.dimension).toBe('ai_token');
    expect(error.details?.used).toBe(1999000000);
    expect(error.details?.limit).toBe(2000000000);
    expect(error.details?.remaining).toBe(1000000);
    expect(error.details?.reserved).toBe(2000000);
    expect(error.headers).toBeUndefined();
  });

  it('IT-QTA-05 reads the committed usage of the ledger rather than of a separate counter', async () => {
    const owner = await createTenant('Ledger Co', 'ledger-co-quota', 'free', 'active');
    await ledger.record(
      {
        tenantId: owner,
        idempotencyKey: 'ledger-1',
        requestFingerprint: 'fingerprint-1',
        costNano: 2000000,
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

    const outcome = await quota.admit(owner, { kind: 'api_call' });

    expect(outcome.admitted).toBe(true);
  });

  it('IT-QTA-06 reads the committed usage of the tenant that asked, and of no other', async () => {
    const busy = await createTenant('Busy Co', 'busy-co', 'free', 'active');
    const quiet = await createTenant('Quiet Co', 'quiet-co', 'free', 'active');
    await commitCalls(busy, 1000);

    const busyOutcome = await quota.admit(busy, { kind: 'api_call' });
    const quietOutcome = await quota.admit(quiet, { kind: 'api_call' });

    expect(busyOutcome.admitted).toBe(false);
    expect(refusalOf(busyOutcome).details?.used).toBe(1000);
    expect(quietOutcome.admitted).toBe(true);
  });

  it('IT-QTA-06 reads no committed usage from another period', async () => {
    const owner = await createTenant('Period Co', 'period-co-quota', 'free', 'active');
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version
       )
       VALUES ($1, 'other-period', 'fingerprint-other', 'api_call', 'api_call', 1, 2000000,
               $2, $3, null, '"{}"'::jsonb, 'internal', 'v1')`,
      [owner, PERIOD_END, new Date('2026-12-01T00:00:00.000Z')],
    );

    const outcome = await quota.admit(owner, { kind: 'api_call' });

    expect(outcome.admitted).toBe(true);
  });

  it('reports a store that cannot be reached without naming it', async () => {
    await service.database.close();

    const failure = await quota
      .admit(TENANT, { kind: 'api_call' })
      .then(() => undefined)
      .catch((error: Error) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(failure?.message).not.toContain('127.0.0.1');
    expect(failure?.message).not.toContain('postgresql://');
    expect(failure?.message).not.toContain('password');

    const readiness = await request(server).get('/health/ready');
    expect(readiness.status).toBe(503);
  });

                                                                                           
  async function commitCalls(owner: string, count: number, prefix = 'bulk'): Promise<void> {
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

  async function commitTokens(owner: string, quantity: number, costNano: number): Promise<void> {
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version
       )
       VALUES ($1, 'tokens-1', 'fingerprint-tokens', 'ai_token', 'ai_token', $2, $3, $4, $5,
               null, '"{}"'::jsonb, 'internal', 'v1')`,
      [owner, quantity, costNano, PERIOD_START, PERIOD_END],
    );
  }

  async function createTenant(
    name: string,
    slug: string,
    planCode: string,
    status: string,
  ): Promise<string> {
    const tenant = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, slug],
    );
    const id = String(tenant.rows[0]?.['id']);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, planCode, status, PERIOD_START, PERIOD_END],
    );
    return id;
  }
});

function refusalOf(outcome: Awaited<ReturnType<QuotaService['admit']>>): ServiceError {
  if (outcome.admitted) {
    throw new Error('The decision admitted the request, so there is no refusal.');
  }
  return outcome.error;
}
