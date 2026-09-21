import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { AccessTokenService } from '../../src/identity/access-token';
import { TenantStateReader } from '../../src/identity/tenant-state';
import { UsageLedger } from '../../src/metering/usage-ledger';
import { UsageAdjustments } from '../../src/metering/usage-adjustments';
import { UsageReport } from '../../src/reporting/usage-report';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                     
  
                                                                                             
                                                                                         
                                                                                            
                                                                              
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const LIFETIME = 86_400;
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-10-31T00:00:00.000Z');

const NOW = new Date('2026-10-16T00:00:00.000Z');

const OVERAGE_PLAN = 'metered';
const OVERAGE_CALLS = 2;
const OVERAGE_PRICE = 5_000_000;
const CALL_PRICE = 2_000_000;

describe('the plan that carries an overage price', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let reads: ReadLayer;
  let report: UsageReport;
  let tenants = 0;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

    reads = new ReadLayer(application);
    const catalogue = new PlanCatalogue(reads);
    report = new UsageReport(
      reads,
      new UsageLedger(application, reads, { now: () => new Date() }),
      catalogue,
      new TenantStateReader(application, reads),
      new UsageAdjustments(application, reads),
    );

    await application.query(
      `INSERT INTO plans (
         code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano,
         api_call_price_nano, input_token_price_nano, cached_input_token_price_nano,
         output_token_price_nano, pricing_version, overage_price_nano, is_active
       )
       VALUES ('metered', 'Metered', $1, 100000, 500000000, $2, 300, 30, 1500, 'v1', $3, true)`,
      [OVERAGE_CALLS, CALL_PRICE, OVERAGE_PRICE],
    );

                                                                                           
    await application.query(
      `INSERT INTO plans (
         code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano,
         api_call_price_nano, input_token_price_nano, cached_input_token_price_nano,
         output_token_price_nano, pricing_version, overage_price_nano, is_active
       )
       VALUES ('plain', 'Plain', $1, 100000, 500000000, $2, 300, 30, 1500, 'v1', NULL, true)`,
      [OVERAGE_CALLS, CALL_PRICE],
    );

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
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-CST-04 admits the units beyond the allowance and charges them at the overage price', async () => {
    const owner = await tenant('Overage Co');
    const token = tokenFor(owner);

    const first = await meter(token, 'overage-first');
    const second = await meter(token, 'overage-second');
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const third = await meter(token, 'overage-third');

    console.log('the answer to the call beyond the allowance', third.body);

    expect(third.status).toBe(201);

    const stored = await application.query(
      `SELECT cost_nano, quantity FROM usage_events
       WHERE tenant_id = $1 ORDER BY created_at, id`,
      [owner],
    );

    expect(stored.rows.map((row) => Number(row['cost_nano']))).toEqual([
      CALL_PRICE,
      CALL_PRICE,
      OVERAGE_PRICE,
    ]);

    const body = await report.report(owner, {}, NOW);

    console.log('the report of a period with an overage', JSON.stringify(body));

    expect(body.dimensions.apiCall.used).toBe(3);
    expect(body.dimensions.apiCall.limit).toBe(OVERAGE_CALLS);
    expect(body.dimensions.apiCall.remaining).toBe(-1);
    expect(body.totals.costNano).toBe(2 * CALL_PRICE + OVERAGE_PRICE);
    expect(body.totals.overageNano).toBe(OVERAGE_PRICE);
    expect(body.totals.overageUsd).toBe('0.005000');
                                                                                  
    expect(body.projection.basis).toBe('elapsed');
    expect(body.projection.projectedNano).toBe(2 * (2 * CALL_PRICE + OVERAGE_PRICE));
                                                         
    expect(body.totals.costNano).not.toBe(body.projection.projectedNano);
  });

  it('IT-CST-04 leaves a plan with no overage price refusing as it always did', async () => {
    const owner = await tenant('No Overage Co', 'plain');
    const token = tokenFor(owner);

    expect((await meter(token, 'plain-1')).status).toBe(201);
    expect((await meter(token, 'plain-2')).status).toBe(201);

                                                 
    const refused = await meter(token, 'plain-3');
    const body = refused.body as { readonly error: { readonly code: string } };

    console.log('the answer to the call beyond the allowance of a plan with no price', body);

    expect(refused.status).toBe(402);
    expect(body.error.code).toBe('PLAN_LIMIT_EXCEEDED');
  });

  it('IT-CST-04 still refuses a request the cost budget does not cover', async () => {
    const owner = await tenant('Budget Co');
    const token = tokenFor(owner);

                                                                 
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       VALUES ($1, 'budget-spent', 'budget-fingerprint', 'ai_token', 'ai_token', 100,
               499000000, $2, $3, null, '"{}"'::jsonb, 'internal', 'v1', $4)`,
      [owner, PERIOD_START, PERIOD_END, PERIOD_START.toISOString()],
    );

    const refused = await request(server)
      .post('/v1/generate')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'budget-refused')
      .send({ prompt: 'a short question' });
    const body = refused.body as { readonly error: { readonly code: string } };

    console.log('the answer to the request the budget does not cover', body);

    expect(refused.status).toBe(402);
    expect(body.error.code).toBe('BUDGET_EXCEEDED');
  });

                                                                
  function meter(token: string, key: string): request.Test {
    return request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', key)
      .send({});
  }

                                                                              
  function tokenFor(tenantId: string): string {
    const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, {
      now: () => new Date(),
    }).issue('11111111-1111-4111-8111-111111111111', tenantId, 'owner');
    return issued.token;
  }

                                                                      
  async function tenant(name: string, planCode: string = OVERAGE_PLAN): Promise<string> {
    tenants += 1;
    const created = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, `overage-${tenants}-${Date.now()}`],
    );
    const id = String(created.rows[0]?.['id']);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, $2, 'active', $3, $4)`,
      [id, planCode, PERIOD_START, PERIOD_END],
    );
    return id;
  }
});
