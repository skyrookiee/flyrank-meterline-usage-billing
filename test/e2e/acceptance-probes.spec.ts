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
import { PaymentDouble } from '../helpers/payment-double';
import { ProviderDouble } from '../helpers/provider-double';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { aWrongDigest, signEvent, WEBHOOK_SECRET } from '../helpers/signed-event';

   
                         
  
                                                                                              
                                                                                          
                                                                                         
                                                         
  
                                                                                              
                                                                                              
                                                                   
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PRICE = 'price_local_plan_pro';
const LIFETIME = 86_400;
const PROVIDER_BASE = 'https://provider.invalid/v1';
const PROVIDER_KEY = 'meterline-test-provider-key-value-0001';
const MODEL = 'MiniMax-M3.1-Flash';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

                                               
const FREE_CALLS = 1000;
                                              
const PRO_CALLS = 50_000;
                                                          
const FREE_CALL_PRICE = 2_000_000;
                                                       
const FRESH_TOKEN_PRICE = 300;
                                                        
const CACHED_TOKEN_PRICE = 30;
                                                  
const OUTPUT_TOKEN_PRICE = 1500;

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: {
      readonly dimension?: string;
      readonly used?: number;
      readonly limit?: number;
      readonly remaining?: number;
      readonly upgradeAvailable?: boolean;
    };
  };
}

interface MeterBody {
  readonly usageEvent: { readonly id: string; readonly costNano: number };
  readonly usage: {
    readonly apiCall: { readonly used: number; readonly limit: number; readonly remaining: number };
  };
}

interface ReportBody {
  readonly plan: { readonly code: string };
  readonly dimensions: {
    readonly apiCall: { readonly used: number; readonly limit: number; readonly costNano: number };
    readonly aiToken: { readonly used: number; readonly limit: number; readonly costNano: number };
  };
  readonly totals: { readonly costNano: number };
}

interface AiBody {
  readonly usage: {
    readonly inputTokens: number;
    readonly cachedInputTokens: number;
    readonly outputTokens: number;
    readonly reasoningReported: boolean;
  };
  readonly cost: { readonly costNano: number; readonly breakdown: Record<string, number> };
  readonly usageEvent: { readonly id: string; readonly costNano: number };
}

describe('the acceptance probes', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let provider: ProviderDouble;
  let payments: PaymentDouble;
  let restoreNetwork: (() => void) | undefined;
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
        PAYMENT_PROVIDER: 'standin',
        STRIPE_HOST: 'localhost',
        STRIPE_PORT: '9100',
        STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
        STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
        STRIPE_PLAN_PRICE_ID_PRO: PRICE,
        PUBLIC_BASE_URL: 'http://localhost:3200',
        PORT: String(port),
        NODE_ENV: 'test',
        DATABASE_URL: database.url,
        DATABASE_STATEMENT_TIMEOUT_MS: '30000',
        MIGRATIONS_DIR: MIGRATIONS,
        AI_MODE: 'live',
        OPENAI_BASE_URL: PROVIDER_BASE,
        OPENAI_API_KEY: PROVIDER_KEY,
        OPENAI_MODEL: MODEL,
        OPENAI_REASONING_EFFORT: 'medium',
        MAX_OUTPUT_TOKENS: '4000',
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    provider = new ProviderDouble();
    payments = new PaymentDouble();
    restoreNetwork = installDoubles();
  }, 600_000);

  afterAll(async () => {
    restoreNetwork?.();
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

     
                                                            
    
                                                                                                
                                                                                        
     
  function installDoubles(): () => void {
    const original = globalThis.fetch;
    const scope = globalThis as unknown as { fetch: typeof globalThis.fetch };

    scope.fetch = (input, init) => {
      const address = addressOf(input);
      return address.includes('/v1/checkout/sessions') || address.includes('/v1/subscriptions')
        ? payments.handle(input, init)
        : provider.handle(input, init);
    };

    return () => {
      scope.fetch = original;
    };
  }

  it('E2E-PRB-01 probe P1 records exactly one event for one key, and mirrors the answer', async () => {
    const owner = await tenant('Probe One Co');
    const key = 'probe-1-retry';

    const first = await meter(owner, key);
    const second = await meter(owner, key);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

                                                          
    expect(second.body).toEqual(first.body);

                                              
    const stored = await application.query(
      'SELECT count(*) AS total FROM usage_events WHERE tenant_id = $1 AND idempotency_key = $2',
      [owner, key],
    );
    expect(Number(stored.rows[0]?.['total'])).toBe(1);
  });

  it('E2E-PRB-02 probe P2 admits the request at the allowance and refuses the one after it', async () => {
    const owner = await tenant('Probe Two Co');
    await usage(owner, FREE_CALLS - 1, FREE_CALL_PRICE);

    const atTheAllowance = await meter(owner, 'probe-2-boundary');
    const pastTheAllowance = await meter(owner, 'probe-2-past');

    expect(atTheAllowance.status).toBe(201);
    expect((atTheAllowance.body as MeterBody).usage.apiCall.used).toBe(FREE_CALLS);
    expect((atTheAllowance.body as MeterBody).usage.apiCall.remaining).toBe(0);

                                                                       
    expect(pastTheAllowance.status).toBe(402);
    const refusal = pastTheAllowance.body as FailureBody;
    expect(refusal.error.code).toBe('PLAN_LIMIT_EXCEEDED');
    expect(refusal.error.message.length).toBeGreaterThan(0);
    expect(refusal.error.details).toMatchObject({
      dimension: 'api_call',
      used: FREE_CALLS,
      limit: FREE_CALLS,
      remaining: 0,
      upgradeAvailable: true,
    });

                                          
    const stored = await application.query(
      'SELECT count(*) AS total FROM usage_events WHERE tenant_id = $1 AND idempotency_key = $2',
      [owner, 'probe-2-past'],
    );
    expect(Number(stored.rows[0]?.['total'])).toBe(0);
  });

  it('E2E-PRB-03 probe P3 flips the tenant to the higher plan and shows the new allowances', async () => {
    const owner = await tenant('Probe Three Co');

    const before = await report(owner);
    expect(before.plan.code).toBe('free');
    expect(before.dimensions.apiCall.limit).toBe(FREE_CALLS);

    await bindProvider(owner, 'sub_probe_3', 'cus_probe_3');
    const applied = await deliver(checkoutCompleted('evt_probe_3', owner));
    expect(applied.status).toBe(200);

    const after = await report(owner);
    expect(after.plan.code).toBe('pro');
    expect(after.dimensions.apiCall.limit).toBe(PRO_CALLS);
  });

  it('E2E-PRB-04 probe P4 refuses a forged event and processes a replayed one once', async () => {
    const owner = await tenant('Probe Four Co');
    await bindProvider(owner, 'sub_probe_4', 'cus_probe_4');
    const body = checkoutCompleted('evt_probe_4', owner);

                                                  
    const forged = await request(server)
      .post('/v1/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', `t=${Math.floor(Date.now() / 1000)},v1=${aWrongDigest()}`)
      .send(body);
    expect(forged.status).toBe(400);
    expect((forged.body as FailureBody).error.code).toBe('INVALID_SIGNATURE');

    const afterTheForgery = await report(owner);
    expect(afterTheForgery.plan.code).toBe('free');

    const real = await deliver(body);
    expect(real.status).toBe(200);
    const replay = await deliver(body);
    expect(replay.status).toBe(200);

    const afterTheReplay = await report(owner);
    expect(afterTheReplay.plan.code).toBe('pro');

    const receipts = await application.query(
      'SELECT count(*) AS total FROM provider_events WHERE provider_event_id = $1',
      ['evt_probe_4'],
    );
    expect(Number(receipts.rows[0]?.['total'])).toBe(1);
  });

  it('E2E-PRB-05 probe P5 reproduces the reported total from the published constants', async () => {
    const owner = await tenant('Probe Five Co');

    const answered = await request(server)
      .post('/v1/generate')
      .set('Authorization', `Bearer ${tokenFor(owner)}`)
      .set('Idempotency-Key', 'probe-5-pricing')
      .send({ prompt: 'What does a cached input token cost?' });
    expect(answered.status).toBe(201);

    const body = answered.body as AiBody;
    const fresh = body.usage.inputTokens - body.usage.cachedInputTokens;
    const byHand =
      fresh * FRESH_TOKEN_PRICE +
      body.usage.cachedInputTokens * CACHED_TOKEN_PRICE +
      body.usage.outputTokens * OUTPUT_TOKEN_PRICE;

    expect(body.cost.costNano).toBe(byHand);

                                                                                                 
    expect(body.usage.reasoningReported).toBe(true);
    expect(body.cost.breakdown).not.toHaveProperty('reasoningNano');
    expect(body.cost.breakdown['freshInputNano']).toBe(fresh * FRESH_TOKEN_PRICE);
    expect(body.cost.breakdown['cachedInputNano']).toBe(
      body.usage.cachedInputTokens * CACHED_TOKEN_PRICE,
    );
    expect(body.cost.breakdown['outputNano']).toBe(body.usage.outputTokens * OUTPUT_TOKEN_PRICE);

    const reported = await report(owner);
    expect(reported.totals.costNano).toBe(byHand);
    expect(reported.dimensions.aiToken.costNano).toBe(byHand);
  });

  it('E2E-PRB-06 probe P6 refuses a failed provider call, bills nothing, and leaves the key usable', async () => {
    const owner = await tenant('Probe Six Co');
    provider.failWith({ kind: 'unreachable' });

    const failed = await request(server)
      .post('/v1/generate')
      .set('Authorization', `Bearer ${tokenFor(owner)}`)
      .set('Idempotency-Key', 'probe-6-failure')
      .send({ prompt: 'This call cannot reach the provider.' });

    expect([502, 503, 504]).toContain(failed.status);
    expect((failed.body as FailureBody).error.code.length).toBeGreaterThan(0);

    const stored = await application.query(
      'SELECT count(*) AS total FROM usage_events WHERE tenant_id = $1 AND idempotency_key = $2',
      [owner, 'probe-6-failure'],
    );
    expect(Number(stored.rows[0]?.['total'])).toBe(0);

                                                                              
    provider.failWith(null);
    const retried = await request(server)
      .post('/v1/generate')
      .set('Authorization', `Bearer ${tokenFor(owner)}`)
      .set('Idempotency-Key', 'probe-6-failure')
      .send({ prompt: 'This call cannot reach the provider.' });
    expect(retried.status).toBe(201);
  });

  it('E2E-PRB-07 probe P7 refuses an unauthenticated request with the standard body', async () => {
    const answer = await request(server).get('/v1/auth/me');

    expect(answer.status).toBe(401);
    const body = answer.body as FailureBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
    expect(body.error.message).toEqual(expect.any(String));
    expect(body.error.requestId).toEqual(expect.any(String));
    expect(body.error.details).toBeUndefined();
  });

                                                                                  
  async function tenant(name: string): Promise<string> {
    tenants += 1;
    const created = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, `probe-${tenants}-${Date.now()}`],
    );
    const id = String(created.rows[0]?.['id']);
    const startedAt = new Date();
    const endsAt = new Date(startedAt.getTime() + 30 * 24 * 60 * 60 * 1000);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', $2, $3)`,
      [id, startedAt, endsAt],
    );
    return id;
  }

                                                                         
  function tokenFor(tenantId: string): string {
    const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, {
      now: () => new Date(),
    }).issue('11111111-1111-4111-8111-111111111111', tenantId, 'owner');
    return issued.token;
  }

  async function meter(tenantId: string, key: string): Promise<request.Response> {
    return request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${tokenFor(tenantId)}`)
      .set('Idempotency-Key', key)
      .send({});
  }

                                                                         
  async function usage(tenantId: string, count: number, price: number): Promise<void> {
    const period = await application.query(
      'SELECT current_period_start, current_period_end FROM subscriptions WHERE tenant_id = $1',
      [tenantId],
    );
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       SELECT $1, 'probe-' || series, 'probe-fingerprint-' || series, 'api_call', 'api_call', 1,
              $4, $2, $3, null, '"{}"'::jsonb, 'internal', 'v1',
              $2::timestamptz + series * interval '1 millisecond'
       FROM generate_series(1, $5::int) AS series`,
      [
        tenantId,
        period.rows[0]?.['current_period_start'],
        period.rows[0]?.['current_period_end'],
        price,
        count,
      ],
    );
  }

                                                    
  async function report(tenantId: string): Promise<ReportBody> {
    const answer = await request(server)
      .get('/v1/usage')
      .set('Authorization', `Bearer ${tokenFor(tenantId)}`);
    return answer.body as ReportBody;
  }

                                                                           
  async function bindProvider(
    tenantId: string,
    subscriptionId: string,
    customerId: string,
  ): Promise<void> {
    await application.query(
      'UPDATE subscriptions SET provider_subscription_id = $2, provider_customer_id = $3 WHERE tenant_id = $1',
      [tenantId, subscriptionId, customerId],
    );
  }

  async function deliver(body: string): Promise<request.Response> {
    const timestamp = Math.floor(Date.now() / 1000);
    return request(server)
      .post('/v1/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signEvent(WEBHOOK_SECRET, timestamp, body))
      .send(body);
  }

  function addressOf(input: unknown): string {
    if (typeof input === 'string') {
      return input;
    }
    if (input instanceof URL) {
      return input.href;
    }
    return (input as { url: string }).url;
  }

  function checkoutCompleted(eventId: string, tenantId: string): string {
    const periodStart = new Date();
    const periodEnd = new Date(periodStart.getTime() + 30 * 24 * 60 * 60 * 1000);

    return JSON.stringify({
      id: eventId,
      type: 'checkout.session.completed',
      data: {
        object: {
          id: `cs_${eventId}`,
          customer: `cus_${eventId}`,
          subscription: `sub_${eventId}`,
          current_period_start: Math.floor(periodStart.getTime() / 1000),
          current_period_end: Math.floor(periodEnd.getTime() / 1000),
          line_items: [{ price: PRICE, quantity: 1 }],
          metadata: { tenantId, planCode: 'pro' },
        },
      },
    });
  }
});
