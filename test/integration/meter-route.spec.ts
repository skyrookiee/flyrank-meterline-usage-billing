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
  readonly user: { readonly id: string; readonly email: string };
  readonly tenant: { readonly id: string; readonly name: string; readonly slug: string };
  readonly subscription: { readonly planCode: string };
}

interface MeterBody {
  readonly usageEvent: { readonly id: string; readonly costNano: number; readonly costUsd: string };
  readonly usage: {
    readonly apiCall: {
      readonly used: number;
      readonly limit: number;
      readonly remaining: number;
      readonly costNano: number;
      readonly costUsd: string;
    };
  };
}

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: Record<string, unknown>;
  };
}

class TestClock {
  constructor(private instant: Date) {}

  now(): Date {
    return this.instant;
  }
}

describe('the billable route', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;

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
    server = service.app.getHttpServer() as Server;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it("IT-MTR-05 keeps one tenant's key and usage out of another tenant's answer", async () => {
    const first = await register('Isolation One', 'isolation-one@example.com');
    const second = await register('Isolation Two', 'isolation-two@example.com');
    await application.query('UPDATE subscriptions SET plan_code = $2 WHERE tenant_id = $1', [
      second.tenant.id,
      'pro',
    ]);

    const firstCall = await meter(first.accessToken, 'shared-key', { metadata: { order: '9f2c' } });
    const secondCall = await meter(second.accessToken, 'shared-key', {
      metadata: { order: '9f2c' },
    });

    console.log("the first tenant's answer", firstCall.body);
    console.log("the second tenant's answer", secondCall.body);

    expect(firstCall.status).toBe(201);
    expect(secondCall.status).toBe(201);

    const firstEvents = await eventsOf(first.tenant.id);
    const secondEvents = await eventsOf(second.tenant.id);
    expect(firstEvents).toHaveLength(1);
    expect(secondEvents).toHaveLength(1);
    expect(secondEvents[0]?.['tenant_id']).toBe(second.tenant.id);
    expect(firstEvents[0]?.['tenant_id']).toBe(first.tenant.id);
    expect(secondEvents[0]?.['id']).not.toBe(firstEvents[0]?.['id']);

    const firstBody = firstCall.body as MeterBody;
    const secondBody = secondCall.body as MeterBody;
    expect(firstBody.usage.apiCall.used).toBe(1);
    expect(secondBody.usage.apiCall.used).toBe(1);
    expect(firstBody.usage.apiCall.costUsd).toBe('0.002000');
    expect(secondBody.usage.apiCall.costUsd).toBe('0.001000');

    expect(firstCall.text).not.toContain(String(secondEvents[0]?.['id']));
    expect(secondCall.text).not.toContain(String(firstEvents[0]?.['id']));
    expect(firstCall.text).not.toContain('0.001000');
    expect(secondCall.text).not.toContain('0.002000');

    const named = await meter(second.accessToken, 'named-tenant', {
      tenantId: first.tenant.id,
    });
    console.log('the answer to a body that names another tenant', named.body);
    expect(named.status).toBe(400);
    expect((named.body as FailureBody).error.code).toBe('VALIDATION_ERROR');
    expect(await eventsOf(first.tenant.id)).toHaveLength(1);
    expect(await eventsOf(second.tenant.id)).toHaveLength(1);
  }, 120_000);

  it('IT-MTR-06 refuses every bad token alike and writes nothing', async () => {
    const owner = await register('Refused Co', 'refused@example.com');
    const before = await countEvents();

    const forged = new AccessTokenService(OTHER_SECRET, LIFETIME, new TestClock(new Date())).issue(
      owner.user.id,
      owner.tenant.id,
      'owner',
    );
    const expired = new AccessTokenService(
      SIGNING_SECRET,
      LIFETIME,
      new TestClock(new Date(Date.now() - (LIFETIME + 60) * 1000)),
    ).issue(owner.user.id, owner.tenant.id, 'owner');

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
      const response = await request(server)
        .post('/v1/meter')
        .set('Idempotency-Key', 'refused-key')
        .set(attempt.headers);

      console.log(`the answer to ${attempt.label}`, response.body);

      expect(response.status).toBe(401);
      answers.push(response.body as FailureBody);
    }

    for (const answer of answers) {
      expect(answer.error.code).toBe('UNAUTHORIZED');
      expect(answer.error.message).toBe(answers[0]?.error.message);
      expect(answer.error.details).toBeUndefined();
    }
    expect(new Set(answers.map((answer) => answer.error.requestId)).size).toBe(4);

    expect(await countEvents()).toBe(before);
    expect(await eventsOf(owner.tenant.id)).toHaveLength(0);
  }, 120_000);

  it('refuses a call over the allowance with the documented status, body and Retry-After', async () => {
    const free = await register('Allowance Co', 'allowance@example.com');
    await fillCalls(free.tenant.id, 1000, 2000000);

    const refused = await meter(free.accessToken, 'over-allowance');
    const body = refused.body as FailureBody;

    console.log('the answer to a call over the free allowance', body);

    expect(refused.status).toBe(402);
    expect(body.error.code).toBe('PLAN_LIMIT_EXCEEDED');
    expect(body.error.details).toMatchObject({
      dimension: 'api_call',
      used: 1000,
      limit: 1000,
      remaining: 0,
      reserved: 1,
      plan: 'free',
      upgradeAvailable: true,
      requiredPlan: 'pro',
    });
    expect(refused.headers['retry-after']).toBeUndefined();
    expect(await countEventsOf(free.tenant.id)).toBe(1000);

    const pro = await register('Exhausted Co', 'exhausted@example.com');
    await application.query('UPDATE subscriptions SET plan_code = $2 WHERE tenant_id = $1', [
      pro.tenant.id,
      'pro',
    ]);
    await fillCalls(pro.tenant.id, 50000, 1000000);

    const exhausted = await meter(pro.accessToken, 'over-allowance');
    const exhaustedBody = exhausted.body as FailureBody;

    console.log('the answer to a call over the highest allowance', exhaustedBody);

    expect(exhausted.status).toBe(429);
    expect(exhaustedBody.error.code).toBe('QUOTA_EXHAUSTED');
    expect(exhaustedBody.error.details).toMatchObject({
      dimension: 'api_call',
      used: 50000,
      limit: 50000,
      remaining: 0,
      reserved: 1,
      plan: 'pro',
      upgradeAvailable: false,
    });
    expect(Number(exhausted.headers['retry-after'])).toBeGreaterThan(0);
    expect(await countEventsOf(pro.tenant.id)).toBe(50000);
  }, 300_000);

                                                                      
  async function register(tenantName: string, email: string): Promise<SessionBody> {
    const response = await request(server)
      .post('/v1/auth/register')
      .send({ email, password: PASSWORD, tenantName });
    expect(response.status).toBe(201);
    return response.body as SessionBody;
  }

  function meter(accessToken: string, key: string, body?: object): request.Test {
    const call = request(server).post('/v1/meter');
    call.set('Authorization', `Bearer ${accessToken}`);
    call.set('Idempotency-Key', key);
    if (body !== undefined) {
      call.send(body);
    }
    return call;
  }

                                          
  async function eventsOf(tenantId: string): Promise<readonly Record<string, unknown>[]> {
    const answer = await application.query(
      'SELECT id, tenant_id, idempotency_key, cost_nano FROM usage_events WHERE tenant_id = $1',
      [tenantId],
    );
    return answer.rows;
  }

  async function countEvents(): Promise<number> {
    const answer = await application.query('SELECT COUNT(*) AS count FROM usage_events');
    return Number(answer.rows[0]?.['count'] ?? 0);
  }

                                          
  async function countEventsOf(tenantId: string): Promise<number> {
    const answer = await application.query(
      'SELECT COUNT(*) AS count FROM usage_events WHERE tenant_id = $1',
      [tenantId],
    );
    return Number(answer.rows[0]?.['count'] ?? 0);
  }

     
                                                                                          
    
                                                                                            
                                                             
     
  async function fillCalls(tenantId: string, calls: number, priceNano: number): Promise<void> {
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version
       )
       SELECT $1, 'filled-' || series, 'fingerprint-filled-' || series, 'api_call', 'api_call', 1,
              $3, s.current_period_start, s.current_period_end, null, '"{}"'::jsonb, 'internal', 'v1'
       FROM generate_series(1, $2::int) AS series
       CROSS JOIN subscriptions s
       WHERE s.tenant_id = $1`,
      [tenantId, calls, priceNano],
    );
  }
});
