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
const OTHER_SECRET = 'meterline-test-signing-secret-value-9999';
const LIFETIME = 86_400;
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

interface DimensionBody {
  readonly used: number;
  readonly limit: number;
  readonly remaining: number;
  readonly costNano: number;
  readonly costUsd: string;
}

interface ReportBody {
  readonly period: { readonly start: string; readonly end: string };
  readonly plan: { readonly code: string; readonly name: string };
  readonly dimensions: {
    readonly apiCall: DimensionBody;
    readonly aiToken: DimensionBody;
  };
  readonly totalCostNano: number;
  readonly totalCostUsd: string;
  readonly aiCostBudget: {
    readonly limitNano: number;
    readonly usedNano: number;
    readonly remainingNano: number;
  };
  readonly generatedAt: string;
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

class TestClock {
  constructor(private instant: Date) {}

  now(): Date {
    return this.instant;
  }
}

describe('the usage report over HTTP', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let first: SessionBody;
  let second: SessionBody;
  let over: SessionBody;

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

    first = await register('report-one@example.com', 'Report One Co');
    second = await register('report-two@example.com', 'Report Two Co');
    over = await register('report-over@example.com', 'Report Over Co');

    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       SELECT $1, 'over-' || series, 'fingerprint-over-' || series, 'api_call', 'api_call', 2000,
              4000000000, s.current_period_start, s.current_period_end, null, '"{}"'::jsonb,
              'internal', 'v1', now()
       FROM subscriptions s, generate_series(1, 1) AS series
       WHERE s.tenant_id = $1`,
      [over.tenant.id],
    );
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-RPT-01 serves the figures the ledger holds', async () => {
    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${first.accessToken}`)
      .set('Idempotency-Key', 'report-e2e-0001')
      .send({ metadata: { order: 'report' } });
    const response = await request(server)
      .get('/v1/usage')
      .set('Authorization', `Bearer ${first.accessToken}`);
    const body = response.body as ReportBody;

    console.log('the report of a tenant with one recorded call', body);

    expect(metered.status).toBe(201);
    expect(response.status).toBe(200);

    expect(body.plan.code).toBe('free');
    expect(body.plan.name).toBe('Free');
    expect(Date.parse(body.period.start)).toBeLessThan(Date.parse(body.period.end));

    expect(body.dimensions.apiCall.used).toBe(1);
    expect(body.dimensions.apiCall.limit).toBe(1000);
    expect(body.dimensions.apiCall.remaining).toBe(999);
    expect(body.dimensions.apiCall.costNano).toBe(2_000_000);
    expect(body.dimensions.apiCall.costUsd).toBe('0.002000');

    expect(body.dimensions.aiToken.used).toBe(0);
    expect(body.dimensions.aiToken.limit).toBe(100_000);
    expect(body.dimensions.aiToken.remaining).toBe(100_000);
    expect(body.dimensions.aiToken.costNano).toBe(0);
    expect(body.dimensions.aiToken.costUsd).toBe('0.000000');

    expect(body.totalCostNano).toBe(2_000_000);
    expect(body.totalCostUsd).toBe('0.002000');

    expect(body.aiCostBudget.limitNano).toBe(500_000_000);
    expect(body.aiCostBudget.usedNano).toBe(0);
    expect(body.aiCostBudget.remainingNano).toBe(500_000_000);

    expect(Date.parse(body.generatedAt)).not.toBeNaN();
  });

  it('E2E-RPT-01 refuses a malformed period and does not find an unknown one', async () => {
    const malformed = await request(server)
      .get('/v1/usage?period=last%20month')
      .set('Authorization', `Bearer ${first.accessToken}`);
    const unknown = await request(server)
      .get('/v1/usage?period=2020-01-01T00%3A00%3A00.000Z')
      .set('Authorization', `Bearer ${first.accessToken}`);

    const malformedBody = malformed.body as FailureBody;
    const unknownBody = unknown.body as FailureBody;

    console.log('the answer to a malformed period', malformedBody);
    console.log('the answer to an unknown period', unknownBody);

    expect(malformed.status).toBe(400);
    expect(malformedBody.error.code).toBe('VALIDATION_ERROR');
    expect(malformedBody.error.details?.fields?.map((field) => field.field)).toContain('period');

    expect(unknown.status).toBe(404);
    expect(unknownBody.error.code).toBe('NOT_FOUND');
    expect(JSON.stringify(unknownBody)).not.toContain('usage');
  });

  it('E2E-RPT-02 serves the report to the calling tenant only', async () => {
    await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${second.accessToken}`)
      .set('Idempotency-Key', 'report-e2e-0002')
      .send({ metadata: { order: 'other' } });

    const response = await request(server)
      .get(`/v1/usage?tenantId=${second.tenant.id}`)
      .set('Authorization', `Bearer ${first.accessToken}`);
    const body = response.body as ReportBody;

    console.log('the report of the first tenant, asked for with the second tenant', body);

    expect(response.status).toBe(200);
    expect(body.dimensions.apiCall.used).toBe(1);
    expect(body.totalCostNano).toBe(2_000_000);

    const text = response.text;
    expect(text).not.toContain(second.tenant.id);
    expect(text).not.toContain('report-e2e-0002');
  });

  it('E2E-RPT-04 answers a tenant that has used too much', async () => {
    const response = await request(server)
      .get('/v1/usage')
      .set('Authorization', `Bearer ${over.accessToken}`);
    const body = response.body as ReportBody;

    console.log('the report of a tenant over its allowance', body);

    expect(response.status).toBe(200);
    expect(response.status).not.toBe(402);
    expect(response.status).not.toBe(429);

    expect(body.dimensions.apiCall.used).toBe(2000);
    expect(body.dimensions.apiCall.limit).toBe(1000);
    expect(body.dimensions.apiCall.remaining).toBe(-1000);
    expect(body.totalCostNano).toBe(4_000_000_000);
  });

  it('refuses every bad token alike and discloses nothing', async () => {
    const forged = new AccessTokenService(OTHER_SECRET, LIFETIME, new TestClock(new Date())).issue(
      '11111111-1111-4111-8111-111111111111',
      first.tenant.id,
      'owner',
    );
    const expired = new AccessTokenService(
      SIGNING_SECRET,
      LIFETIME,
      new TestClock(new Date(Date.now() - (LIFETIME + 60) * 1000)),
    ).issue('11111111-1111-4111-8111-111111111111', first.tenant.id, 'owner');

    const attempts: readonly {
      readonly label: string;
      readonly headers: Record<string, string>;
    }[] = [
      { label: 'no token at all', headers: {} },
      { label: 'a malformed header', headers: { Authorization: 'Bearer' } },
      { label: 'a wrongly signed token', headers: { Authorization: `Bearer ${forged.token}` } },
      { label: 'an expired token', headers: { Authorization: `Bearer ${expired.token}` } },
    ];

    const answers: FailureBody[] = [];
    for (const attempt of attempts) {
      const response = await request(server).get('/v1/usage').set(attempt.headers);
      const body = response.body as FailureBody;

      console.log(`the answer to ${attempt.label}`, body);

      expect(response.status).toBe(401);
      answers.push(body);
    }

    for (const answer of answers) {
      expect(answer.error.code).toBe('UNAUTHORIZED');
      expect(answer.error.message).toBe(answers[0]?.error.message);
    }
    expect(new Set(answers.map((answer) => answer.error.requestId)).size).toBe(4);
  });

  it('writes nothing when it serves the report', async () => {
    const before = await counts();

    await request(server).get('/v1/usage').set('Authorization', `Bearer ${first.accessToken}`);

    expect(await counts()).toEqual(before);
  });

                                                                                      
  async function counts(): Promise<Record<string, number>> {
    const tables = ['usage_events', 'subscriptions', 'usage_rollups'];
    const answer: Record<string, number> = {};
    for (const table of tables) {
      const rows = await application.query(`SELECT count(*) AS count FROM ${table}`);
      answer[table] = Number(rows.rows[0]?.['count']);
    }
    return answer;
  }

                                                                
  async function register(address: string, name: string): Promise<SessionBody> {
    const response = await request(server)
      .post('/v1/auth/register')
      .send({ email: address, password: PASSWORD, tenantName: name });
    if (response.status !== 201) {
      throw new Error(`the tenant was not registered: ${response.status} ${response.text}`);
    }
    return response.body as SessionBody;
  }
});
