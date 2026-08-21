import { join } from 'node:path';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { costApiCalls } from '../../src/costing/cost-engine';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ServiceError } from '../../src/errors/service-error';
import { MeteringCommand } from '../../src/metering/metering-command';
import type { MeteringRequest } from '../../src/metering/metering-command';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                       
  
                                                                                              
                                                                                   
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

                                                             
const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

describe('the metering command', () => {
  let service: RunningService;
  let database: TestDatabase;
  let application: DatabaseClient;
  let command: MeteringCommand;

  beforeAll(async () => {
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
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-MTR-03 meters a request once, replays the second, and refuses a reused key', async () => {
    const owner = await createTenant('Once Co', 'once-co', 'free', 'active');

    const first = await command.execute(request(owner, 'order-9f2c', 'fingerprint-one'));

    expect(first.status).toBe(201);
    expect(first.replayed).toBe(false);
    const body = JSON.parse(first.body) as Record<string, Record<string, unknown>>;
    expect(body['usageEvent']?.['dimension']).toBe('api_call');
    expect(body['usageEvent']?.['quantity']).toBe(1);
    expect(body['usageEvent']?.['costNano']).toBe(2000000);
    expect(body['usageEvent']?.['costUsd']).toBe('0.002000');
    expect(body['usageEvent']?.['idempotencyKey']).toBe('order-9f2c');
    expect(body['usageEvent']?.['periodStart']).toBe(PERIOD_START.toISOString());
    expect(body['usageEvent']?.['periodEnd']).toBe(PERIOD_END.toISOString());
    expect(body['usage']?.['apiCall']).toEqual({
      used: 1,
      limit: 1000,
      remaining: 999,
      costNano: 2000000,
      costUsd: '0.002000',
    });
    expect(body['usage']?.['aiToken']).toEqual({
      used: 0,
      limit: 100000,
      remaining: 100000,
      costNano: 0,
      costUsd: '0.000000',
    });

    const events = await eventsOf(owner);
    expect(events).toHaveLength(1);

    const second = await command.execute(request(owner, 'order-9f2c', 'fingerprint-one'));

    expect(second.status).toBe(201);
    expect(second.replayed).toBe(true);
    expect(second.body).toBe(first.body);
    expect(await eventsOf(owner)).toHaveLength(1);

    const conflict = await failureOf(() =>
      command.execute(request(owner, 'order-9f2c', 'fingerprint-two')),
    );

    expect(conflict).toBeInstanceOf(ServiceError);
    expect((conflict as ServiceError).code).toBe('IDEMPOTENCY_KEY_CONFLICT');
    expect(await eventsOf(owner)).toHaveLength(1);
    expect(await committedCalls(owner)).toBe(1);
  }, 120_000);

  it('IT-MTR-04 records the event in the subscription period, and totals only that period', async () => {
    const start = new Date('2026-10-10T00:00:00.000Z');
    const end = new Date('2026-11-10T00:00:00.000Z');
    const owner = await createTenant(
      'Period Co',
      'period-co-metering',
      'free',
      'active',
      start,
      end,
    );

                                                                            
    await insertEvent(
      owner,
      'other-period',
      'api_call',
      1,
      2000000,
      new Date('2026-09-01T00:00:00.000Z'),
      new Date('2026-10-01T00:00:00.000Z'),
    );

    const answer = await command.execute(request(owner, 'period-key', 'fingerprint-period'));
    const body = JSON.parse(answer.body) as Record<string, Record<string, unknown>>;

    expect(body['usageEvent']?.['periodStart']).toBe(start.toISOString());
    expect(body['usageEvent']?.['periodEnd']).toBe(end.toISOString());
    expect(body['usage']?.['apiCall']).toMatchObject({ used: 1, costNano: 2000000 });
  }, 120_000);

  it('IT-CST-03 reports the exact sum of the events, in both dimensions', async () => {
    const owner = await createTenant('Sum Co', 'sum-co', 'free', 'active');

    await insertEvent(owner, 'tokens-1', 'ai_token', 1552, 667200, PERIOD_START, PERIOD_END);
    await insertEvent(owner, 'tokens-2', 'ai_token', 100, 30000, PERIOD_START, PERIOD_END);
    await command.execute(request(owner, 'sum-key', 'fingerprint-sum'));

    const answer = await command.execute(request(owner, 'sum-key-2', 'fingerprint-sum-2'));
    const body = JSON.parse(answer.body) as Record<string, Record<string, unknown>>;

    const rows = await application.query(
      `SELECT usage_dimension, SUM(quantity) AS quantity, SUM(cost_nano) AS cost_nano
         FROM usage_events WHERE tenant_id = $1 GROUP BY usage_dimension`,
      [owner],
    );
    const sums = new Map(
      rows.rows.map((row) => [
        String(row['usage_dimension']),
        { quantity: Number(row['quantity']), costNano: Number(row['cost_nano']) },
      ]),
    );

    expect(body['usage']?.['apiCall']).toMatchObject({
      used: sums.get('api_call')?.quantity,
      costNano: sums.get('api_call')?.costNano,
    });
    expect(body['usage']?.['aiToken']).toMatchObject({
      used: sums.get('ai_token')?.quantity,
      costNano: sums.get('ai_token')?.costNano,
    });
    expect(sums.get('ai_token')?.quantity).toBe(1652);
    expect(sums.get('ai_token')?.costNano).toBe(697200);
  }, 120_000);

  it('refuses a request over the allowance and leaves the store as it was', async () => {
    const owner = await createTenant('Refused Co', 'refused-co', 'free', 'active');
    await insertCalls(owner, 1000, 'bulk');

    const failure = await failureOf(() =>
      command.execute(request(owner, 'refused-key', 'fingerprint-refused')),
    );

    expect(failure).toBeInstanceOf(ServiceError);
    expect((failure as ServiceError).code).toBe('PLAN_LIMIT_EXCEEDED');
    expect(await eventsOf(owner)).toHaveLength(1000);
    expect(await committedCalls(owner)).toBe(1000);
  }, 120_000);

  function request(owner: string, key: string, fingerprint: string): MeteringRequest {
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

                                          
  async function eventsOf(owner: string): Promise<readonly unknown[]> {
    const answer = await application.query(
      'SELECT id FROM usage_events WHERE tenant_id = $1 ORDER BY created_at, id',
      [owner],
    );
    return answer.rows;
  }

                                                        
  async function committedCalls(owner: string): Promise<number> {
    const answer = await application.query(
      `SELECT SUM(quantity) AS quantity FROM usage_events
         WHERE tenant_id = $1 AND usage_dimension = 'api_call' AND period_start = $2`,
      [owner, PERIOD_START],
    );
    return Number(answer.rows[0]?.['quantity'] ?? 0);
  }

  async function insertEvent(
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

                                                                   
  async function insertCalls(owner: string, count: number, prefix: string): Promise<void> {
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

  async function createTenant(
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
});

                                                                         
async function failureOf(work: () => Promise<unknown>): Promise<unknown> {
  try {
    await work();
    return undefined;
  } catch (error) {
    return error;
  }
}
