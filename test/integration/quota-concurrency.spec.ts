import { join } from 'node:path';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import type { ServiceError } from '../../src/errors/service-error';
import { UsageLedger } from '../../src/metering/usage-ledger';
import type { AdmissionOutcome } from '../../src/quota/admission';
import { QuotaService } from '../../src/quota/quota-service';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                           
  
                                                                                            
                                                                                         
                                                                                             
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

describe('the admission decision under concurrency', () => {
  let service: RunningService;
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
        DATABASE_POOL_MAX: '24',
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: MIGRATIONS,
      },
      exit: jest.fn(),
    });
    ledger = service.app.get(UsageLedger);
    quota = service.app.get(QuotaService);
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-QTA-01 admits one of two simultaneous requests and refuses the other', async () => {
    const owner = await createTenant('Race Co', 'race-co', 'free', 'active');
    await commitCalls(owner, 999);

    const outcomes = await Promise.all([meter(owner, 'race-1'), meter(owner, 'race-2')]);

    expect(outcomes.filter((outcome) => outcome.admitted)).toHaveLength(1);
    const refused = outcomes.filter((outcome) => !outcome.admitted);
    expect(refused).toHaveLength(1);
    expect(refusalOf(refused[0]).code).toBe('PLAN_LIMIT_EXCEEDED');

    expect(await meteredCount(owner, ['race-1', 'race-2'])).toBe(1);
    const committed = await ledger.committedUsage(owner, 'api_call', PERIOD_START);
    expect(committed.quantity).toBe(1000);
  });

  it('IT-QTA-01 reads the committed usage after the lock, not before it', async () => {
    const owner = await createTenant('Order Co', 'order-co', 'free', 'active');
    await commitCalls(owner, 999);

    const outcomes = await Promise.all([meter(owner, 'order-1'), meter(owner, 'order-2')]);

    expect(outcomes.filter((outcome) => outcome.admitted)).toHaveLength(1);
    expect(outcomes.filter((outcome) => !outcome.admitted)).toHaveLength(1);
    const committed = await ledger.committedUsage(owner, 'api_call', PERIOD_START);
    expect(committed.quantity).toBe(1000);
  });

  it('IT-QTA-02 leaves the store exactly as it was when a request is refused', async () => {
    const owner = await createTenant('Refusal Co', 'refusal-co', 'free', 'active');
    await commitCalls(owner, 1000);

    const before = await eventTotals(owner);
    const outcome = await meter(owner, 'refused-key');
    const after = await eventTotals(owner);

    expect(outcome.admitted).toBe(false);
    expect(after).toEqual(before);
    expect(await eventCount(owner, 'refused-key')).toBe(0);

    await application.query('DELETE FROM usage_events WHERE tenant_id = $1', [owner]);
    const retried = await meter(owner, 'refused-key');
    expect(retried.admitted).toBe(true);
    expect(await eventCount(owner, 'refused-key')).toBe(1);
  });

  it('IT-QTA-03 produces one event and one answer for two simultaneous requests with one key', async () => {
    const owner = await createTenant('Same Key Co', 'same-key-co', 'free', 'active');

    const answers = await Promise.all([meter(owner, 'order-9f2c'), meter(owner, 'order-9f2c')]);

    expect(await eventCount(owner, 'order-9f2c')).toBe(1);
    expect(answers[0]).toEqual(answers[1]);
    expect(answers[0].admitted).toBe(true);
  });

  it('IT-QTA-04 never oversells the allowance under a burst of simultaneous requests', async () => {
    const owner = await createTenant('Burst Co', 'burst-co', 'free', 'active');
    await commitCalls(owner, 995);

    const outcomes = await Promise.all(
      Array.from({ length: 10 }, (_unused, index) => meter(owner, `burst-${index}`)),
    );

    expect(outcomes.filter((outcome) => outcome.admitted)).toHaveLength(5);
    expect(outcomes.filter((outcome) => !outcome.admitted)).toHaveLength(5);
    expect(
      await meteredCount(owner, [
        'burst-0',
        'burst-1',
        'burst-2',
        'burst-3',
        'burst-4',
        'burst-5',
        'burst-6',
        'burst-7',
        'burst-8',
        'burst-9',
      ]),
    ).toBe(5);
    const committed = await ledger.committedUsage(owner, 'api_call', PERIOD_START);
    expect(committed.quantity).toBe(1000);
  });

  it('IT-QTA-04 does not serialise one tenant against another', async () => {
    const first = await createTenant('Free Tenant Co', 'free-tenant-co', 'free', 'active');
    const second = await createTenant('Other Tenant Co', 'other-tenant-co', 'free', 'active');
    await commitCalls(first, 999);
    await commitCalls(second, 999);

    const outcomes = await Promise.all([meter(first, 'first-1'), meter(second, 'second-1')]);

    expect(outcomes.every((outcome) => outcome.admitted)).toBe(true);
    expect(await ledger.committedUsage(first, 'api_call', PERIOD_START)).toMatchObject({
      quantity: 1000,
    });
    expect(await ledger.committedUsage(second, 'api_call', PERIOD_START)).toMatchObject({
      quantity: 1000,
    });
  });

  it('IT-QTA-02 rolls the whole operation back when the store fails after the decision', async () => {
    const owner = await createTenant('Rollback Co', 'rollback-co', 'free', 'active');
    await commitCalls(owner, 999);
    const before = await eventTotals(owner);

    const failure = await service.database
      .transaction(async () => {
        const outcome = await quota.admit(owner, { kind: 'api_call' });
        expect(outcome.admitted).toBe(true);
        throw new Error('the store became unavailable after the decision');
      })
      .then(() => undefined)
      .catch((error: Error) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(await eventTotals(owner)).toEqual(before);
  });

     
                                                                        
    
                                                                                       
                                                                     
     
  async function meter(tenantId: string, key: string): Promise<AdmissionOutcome> {
    return service.database.transaction(async () => {
      const outcome = await quota.admit(tenantId, { kind: 'api_call' });
      if (outcome.admitted) {
        await ledger.record(
          {
            tenantId,
            idempotencyKey: key,
            requestFingerprint: `fingerprint-${key}`,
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
      }
      return outcome;
    });
  }

  async function eventCount(tenantId: string, key?: string): Promise<number> {
    const answer = await application.query(
      key === undefined
        ? 'SELECT count(*)::int AS count FROM usage_events WHERE tenant_id = $1'
        : 'SELECT count(*)::int AS count FROM usage_events WHERE tenant_id = $1 AND idempotency_key = $2',
      key === undefined ? [tenantId] : [tenantId, key],
    );
    return Number(answer.rows[0]?.['count']);
  }

  async function meteredCount(tenantId: string, keys: readonly string[]): Promise<number> {
    const answer = await application.query(
      'SELECT count(*)::int AS count FROM usage_events WHERE tenant_id = $1 AND idempotency_key = ANY($2::text[])',
      [tenantId, keys],
    );
    return Number(answer.rows[0]?.['count']);
  }

                                                                                       
  async function eventTotals(tenantId: string): Promise<{ count: number; cost: string }> {
    const answer = await application.query(
      `SELECT count(*)::int AS count, COALESCE(SUM(cost_nano), 0)::text AS cost
         FROM usage_events WHERE tenant_id = $1`,
      [tenantId],
    );
    return {
      count: Number(answer.rows[0]?.['count']),
      cost: String(answer.rows[0]?.['cost']),
    };
  }

                                                                                           
  async function commitCalls(tenantId: string, count: number, prefix = 'bulk'): Promise<void> {
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version
       )
       SELECT $1, $2 || '-' || series, 'fingerprint-' || series, 'api_call', 'api_call', 1,
              2000000, $3, $4, null, '"{}"'::jsonb, 'internal', 'v1'
       FROM generate_series(1, $5) AS series`,
      [tenantId, prefix, PERIOD_START, PERIOD_END, count],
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

function refusalOf(outcome: AdmissionOutcome | undefined): ServiceError {
  if (outcome === undefined || outcome.admitted) {
    throw new Error('The decision admitted the request, so there is no refusal.');
  }
  return outcome.error;
}
