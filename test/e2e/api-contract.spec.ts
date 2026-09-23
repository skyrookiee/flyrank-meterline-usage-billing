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
const PASSWORD = 'correct horse battery staple';
const LIFETIME = 86_400;

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

                                                         
const FREE_CALLS = 1000;
                                                                     
const FREE_CALL_PRICE = 2_000_000;
                                                        
const PRO_CALLS = 50_000;
                                                        
const PRO_TOKENS = 5_000_000;
                                                            
const PRO_BUDGET = 2_000_000_000;
                                                       
const FRESH_TOKEN_PRICE = 300;
                                                        
const CACHED_TOKEN_PRICE = 30;
                                                  
const OUTPUT_TOKEN_PRICE = 1500;

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: Record<string, unknown>;
  };
}

interface SessionBody {
  readonly accessToken: string;
  readonly user: { readonly id: string };
  readonly tenant: { readonly id: string };
}

interface CatalogueBody {
  readonly plans: readonly {
    readonly code: string;
    readonly name: string;
    readonly monthlyApiCallLimit: number;
    readonly monthlyAiTokenLimit: number;
    readonly monthlyCostBudgetNano: number;
    readonly monthlyCostBudgetUsd: string;
    readonly pricing: {
      readonly version: string;
      readonly apiCallNano: number;
      readonly freshInputTokenNano: number;
      readonly cachedInputTokenNano: number;
      readonly outputTokenNano: number;
    };
  }[];
}

interface ReportBody {
  readonly period: { readonly start: string; readonly end: string };
  readonly plan: { readonly code: string };
  readonly dimensions: {
    readonly apiCall: {
      readonly used: number;
      readonly limit: number;
      readonly costNano: number;
      readonly costUsd: string;
    };
    readonly aiToken: {
      readonly used: number;
      readonly limit: number;
      readonly costNano: number;
      readonly costUsd: string;
    };
  };
  readonly totals: {
    readonly costNano: number;
    readonly costUsd: string;
  };
  readonly budget: {
    readonly limitNano: number;
    readonly usedNano: number;
    readonly remainingNano: number;
  };
}

describe('the interface contract', () => {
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

    session = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'contract@example.com', password: PASSWORD, tenantName: 'Contract Co' })
    ).body as SessionBody;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-CTR-01 opens the routes that carry no tenant', async () => {
    const plans = await request(server).get('/v1/plans');
    expect(plans.status).toBe(200);

    const health = await request(server).get('/health');
    expect(health.status).toBe(200);
    expect(health.body).toMatchObject({ status: 'ok', service: 'meterline' });

    const readiness = await request(server).get('/health/ready');
    expect(readiness.status).toBe(200);
    expect(readiness.body).toMatchObject({ status: 'ok' });
  });

  it('E2E-CTR-01 guards every route that acts for a tenant', async () => {
    const guarded = [
      '/v1/auth/me',
      '/v1/usage',
      '/v1/usage/events',
      '/v1/statements',
      '/v1/billing/subscription',
    ];

    for (const path of guarded) {
      const answer = await request(server).get(path);

      console.log('the answer of', path, answer.status);

      expect(answer.status).toBe(401);
      const body = answer.body as FailureBody;
      expect(body.error.code).toBe('UNAUTHORIZED');
      expect(body.error.requestId).toEqual(expect.any(String));
    }
  });

  it('E2E-CTR-01 demands a key on a billable route before it asks who is calling', async () => {
    const withoutKey = await request(server).post('/v1/meter').send({});

    console.log('the answer of a billable route with no key', withoutKey.status);

    expect(withoutKey.status).toBe(400);
    expect((withoutKey.body as FailureBody).error.code).toBe('MISSING_IDEMPOTENCY_KEY');

    const withoutCredential = await request(server)
      .post('/v1/meter')
      .set('Idempotency-Key', 'contract-no-credential')
      .send({});

    expect(withoutCredential.status).toBe(401);
    expect((withoutCredential.body as FailureBody).error.code).toBe('UNAUTHORIZED');
  });

  it('E2E-CTR-01 keeps the operator view to the owners', async () => {
    const member = new AccessTokenService(SIGNING_SECRET, LIFETIME, {
      now: () => new Date(),
    }).issue(session.user.id, session.tenant.id, 'member');

    const answer = await request(server)
      .get('/v1/jobs')
      .set('Authorization', `Bearer ${member.token}`);

    console.log('the answer of a member on the operator view', answer.status);

    expect(answer.status).toBe(403);
    expect((answer.body as FailureBody).error.code).toBe('FORBIDDEN');
  });

  it('E2E-CTR-01 answers a route that does not exist in the standard shape', async () => {
    const answer = await request(server).get('/v1/no-such-route');

    console.log('the answer of a route that does not exist', answer.status);

    expect(answer.status).toBe(404);
    const body = answer.body as FailureBody;
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.message).toEqual(expect.any(String));
    expect(answer.headers['x-request-id']).toBe(body.error.requestId);
  });

  it('E2E-CTR-01 publishes the pinned figures', async () => {
    const answer = await request(server).get('/v1/plans');
    const body = answer.body as CatalogueBody;

    const free = body.plans.find((plan) => plan.code === 'free');
    const pro = body.plans.find((plan) => plan.code === 'pro');

    console.log('the published catalogue', JSON.stringify(body));

    expect(free?.monthlyApiCallLimit).toBe(FREE_CALLS);
    expect(free?.monthlyAiTokenLimit).toBe(100_000);
    expect(free?.monthlyCostBudgetNano).toBe(500_000_000);
    expect(free?.monthlyCostBudgetUsd).toBe('0.500000');
    expect(free?.pricing.apiCallNano).toBe(FREE_CALL_PRICE);

    expect(pro?.monthlyApiCallLimit).toBe(PRO_CALLS);
    expect(pro?.monthlyAiTokenLimit).toBe(PRO_TOKENS);
    expect(pro?.monthlyCostBudgetNano).toBe(PRO_BUDGET);

    for (const plan of body.plans) {
      expect(plan.pricing.version).toBe('v1');
      expect(plan.pricing.freshInputTokenNano).toBe(FRESH_TOKEN_PRICE);
      expect(plan.pricing.cachedInputTokenNano).toBe(CACHED_TOKEN_PRICE);
      expect(plan.pricing.outputTokenNano).toBe(OUTPUT_TOKEN_PRICE);
                                                                                       
                                  
      expect(plan.pricing.cachedInputTokenNano).toBeLessThan(plan.pricing.freshInputTokenNano);
    }
  });

  it('E2E-CTR-01 states the money as exact integers and as six decimals', async () => {
    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('Idempotency-Key', 'contract-meter-1')
      .send({});

    expect(metered.status).toBe(201);

    const answer = await request(server)
      .get('/v1/usage')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as ReportBody;

    console.log('the report', JSON.stringify(body));

    expect(body.dimensions.apiCall.used).toBe(1);
    expect(body.dimensions.apiCall.limit).toBe(FREE_CALLS);
    expect(body.dimensions.apiCall.costNano).toBe(FREE_CALL_PRICE);
    expect(body.totals.costNano).toBe(FREE_CALL_PRICE);
    expect(body.totals.costUsd).toBe('0.002000');

    for (const amount of [
      body.dimensions.apiCall.costNano,
      body.dimensions.aiToken.costNano,
      body.totals.costNano,
      body.budget.limitNano,
      body.budget.usedNano,
      body.budget.remainingNano,
    ]) {
      expect(Number.isSafeInteger(amount)).toBe(true);
    }

    for (const amount of [
      body.dimensions.apiCall.costUsd,
      body.dimensions.aiToken.costUsd,
      body.totals.costUsd,
    ]) {
      expect(amount).toMatch(/^-?\d+\.\d{6}$/);
    }
  });

  it('E2E-CTR-01 answers the same money on the statement as on the report', async () => {
    const answer = await request(server)
      .get('/v1/statements')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as {
      readonly lines: readonly { readonly costNano: number; readonly costUsd: string }[];
      readonly totals: {
        readonly costNano: number;
        readonly costUsd: string;
      };
      readonly pricing: { readonly version: string };
    };

    console.log('the statement', JSON.stringify(body));

    expect(answer.status).toBe(200);
    expect(body.pricing.version).toBe('v1');
    expect(body.totals.costNano).toBe(body.lines.reduce((sum, line) => sum + line.costNano, 0));
    expect(body.totals.costUsd).toBe('0.002000');
    expect(body.lines[0]?.costUsd).toBe('0.002000');
  });

  it('E2E-CTR-01 publishes the report in the versioned shape', async () => {
    const answer = await request(server)
      .get('/v1/usage')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as Record<string, unknown>;

    console.log('the report', JSON.stringify(body));

    expect(body['schemaVersion']).toBe('3.1');
    expect(body['documentType']).toBe('usage-report');

    const tenant = body['tenant'] as Record<string, unknown>;
    expect(tenant['currency']).toBe('USD');
    expect(tenant['name']).toEqual(expect.any(String));

    const plan = body['plan'] as Record<string, unknown>;
    expect(plan['pricingVersion']).toBe('v1');

    const period = body['period'] as Record<string, unknown>;
    expect(period['code']).toMatch(/^\d{4}-\d{2}$/);

    const dimensions = body['dimensions'] as Record<string, Record<string, unknown>>;
    expect(dimensions['apiCall']?.['percentUsed']).toEqual(expect.any(Number));
    expect(dimensions['apiCall']?.['overageNano']).toEqual(expect.any(Number));

    const totals = body['totals'] as Record<string, unknown>;
    expect(totals['currency']).toBe('USD');
    expect(totals['costNano']).toBe(2_000_000);

    const budget = body['budget'] as Record<string, unknown>;
    expect(budget['percentUsed']).toEqual(expect.any(Number));

    const links = body['links'] as Record<string, unknown>;
    expect(links['self']).toEqual(expect.any(String));
    expect(links['statement']).toEqual(expect.any(String));

    expect(totals['costNano']).toBe(2_000_000);
    expect(totals['costUsd']).toBe('0.002000');
    expect(body['budget']).toBeDefined();
  });

  it('E2E-CTR-01 pages the statement and filters it by dimension', async () => {
    const page = await request(server)
      .get('/v1/statements?limit=1')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = page.body as {
      readonly lines: readonly unknown[];
      readonly nextCursor?: string;
      readonly hasMore: boolean;
    };

    console.log('the first page', JSON.stringify(body));

    expect(page.status).toBe(200);
    expect(body.lines).toHaveLength(1);
    expect(body.hasMore).toBe(false);
    expect(body.nextCursor).toBeUndefined();

    const filtered = await request(server)
      .get('/v1/statements?dimension=ai_token')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const filteredBody = filtered.body as { readonly lines: readonly unknown[] };

    console.log('the filtered statement', JSON.stringify(filteredBody));

    expect(filtered.status).toBe(200);
    expect(filteredBody.lines).toHaveLength(0);

    const refused = await request(server)
      .get('/v1/statements?dimension=no-such-dimension')
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(refused.status).toBe(400);
    expect((refused.body as FailureBody).error.code).toBe('VALIDATION_ERROR');
  });
});
