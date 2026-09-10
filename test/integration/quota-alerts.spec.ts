import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { AccessTokenService } from '../../src/identity/access-token';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                    
  
                                                                                               
                                                                                              
                                                                                        
  
                                                                                               
                                                                                                
                                              
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const LIFETIME = 86_400;
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

                                              
const FREE_CALLS = 1000;

const EIGHTY = 80;
const ONE_HUNDRED = 100;

interface NoticeRow {
  readonly alert_type: string;
  readonly severity: string;
  readonly message: string;
  readonly tenant_id: string;
  readonly usage_dimension: string;
  readonly threshold_percent: number;
  readonly used_quantity: number;
  readonly limit_quantity: number;
  readonly period_start: Date;
  readonly period_end: Date;
}

class TestClock {
  constructor(private instant: Date) {}
  now(): Date {
    return this.instant;
  }
}

describe('the quota notices', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let tenants = 0;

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

  it('IT-RPT-06 raises one notice at each threshold and none for a refused request', async () => {
    const owner = await createTenant('Notice Co');
    const token = tokenFor(owner);

                                                                              
    await recordCalls(owner, 'notice', 799);

    const first = await meter(token, 'notice-first');
    expect(first.status).toBe(201);

    const afterFirst = await notices(owner);

    console.log('the notices after the first crossing', afterFirst);

    expect(afterFirst).toHaveLength(1);
    expect(afterFirst[0]?.alert_type).toBe('quota_threshold');
    expect(afterFirst[0]?.tenant_id).toBe(owner);
    expect(afterFirst[0]?.usage_dimension).toBe('api_call');
    expect(afterFirst[0]?.threshold_percent).toBe(EIGHTY);
    expect(afterFirst[0]?.used_quantity).toBe(800);
    expect(afterFirst[0]?.limit_quantity).toBe(FREE_CALLS);
    expect(afterFirst[0]?.severity).toBe('warning');
    expect(afterFirst[0]?.message).toContain('800');
    expect(afterFirst[0]?.message).toContain('1000');
    expect(afterFirst[0]?.period_start).toEqual(PERIOD_START);
    expect(afterFirst[0]?.period_end).toEqual(PERIOD_END);

    const second = await meter(token, 'notice-second');
    expect(second.status).toBe(201);
    expect(await notices(owner)).toHaveLength(1);

                                                                                        
    await recordCalls(owner, 'notice-more', 198);
    const third = await meter(token, 'notice-third');
    expect(third.status).toBe(201);

    const afterThird = await notices(owner);

    console.log('the notices after the second threshold', afterThird);

    expect(afterThird).toHaveLength(2);
    expect(afterThird.map((row) => row.threshold_percent)).toEqual([EIGHTY, ONE_HUNDRED]);
    expect(afterThird[1]?.severity).toBe('critical');
    expect(afterThird[1]?.used_quantity).toBe(FREE_CALLS);
    expect(afterThird[1]?.limit_quantity).toBe(FREE_CALLS);

                                                      
    const refused = await meter(token, 'notice-refused');
    const refusedBody = refused.body as { readonly error: { readonly code: string } };

    console.log('the answer to the request beyond the allowance', refusedBody);

    expect(refused.status).toBe(402);
    expect(refusedBody.error.code).toBe('PLAN_LIMIT_EXCEEDED');
    expect(await notices(owner)).toHaveLength(2);

                                                                               
    const tokenNotices = await notices(owner, 'ai_token');
    expect(tokenNotices).toHaveLength(0);
  });

                                                                  
  function meter(token: string, key: string): request.Test {
    return request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', key)
      .send({});
  }

  async function notices(owner: string, dimension?: string): Promise<NoticeRow[]> {
    const answer = await application.query(
      `SELECT alert_type, severity, message, tenant_id, usage_dimension, threshold_percent,
              used_quantity, limit_quantity, period_start, period_end
       FROM alerts
       WHERE tenant_id = $1 AND ($2::usage_dimension IS NULL OR usage_dimension = $2)
       ORDER BY threshold_percent`,
      [owner, dimension ?? null],
    );
    return answer.rows as unknown as NoticeRow[];
  }

                                                                              
  function tokenFor(tenantId: string): string {
    const issued = new AccessTokenService(
      SIGNING_SECRET,
      LIFETIME,
      new TestClock(new Date()),
    ).issue('11111111-1111-4111-8111-111111111111', tenantId, 'owner');
    return issued.token;
  }

  async function createTenant(name: string): Promise<string> {
    tenants += 1;
    const tenant = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, `notice-${tenants}-${Date.now()}`],
    );
    const id = String(tenant.rows[0]?.['id']);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', $2, $3)`,
      [id, PERIOD_START, PERIOD_END],
    );
    return id;
  }

                                                              
  async function recordCalls(owner: string, prefix: string, count: number): Promise<void> {
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       SELECT $1, $2 || '-' || series, $2 || '-fingerprint-' || series, 'api_call', 'api_call', 1,
              2000000, $3, $4, null, '"{}"'::jsonb, 'internal', 'v1',
              $5::timestamptz + series * interval '1 minute'
       FROM generate_series(1, $6::int) AS series`,
      [owner, prefix, PERIOD_START, PERIOD_END, PERIOD_START, count],
    );
  }
});
