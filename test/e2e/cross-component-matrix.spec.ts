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
import { ProviderDouble } from '../helpers/provider-double';
import { signEvent, WEBHOOK_SECRET } from '../helpers/signed-event';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                              
  
                                                                                            
                                                                                        
                                                                                               
                                                            
  
                                                                                              
                                                            
   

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
const FREE_TOKENS = 100_000;
const PRO_TOKENS = 5_000_000;
const FREE_CALL_PRICE = 2_000_000;
const PRO_CALL_PRICE = 1_000_000;
const AI_COST = 667_200;

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly details?: {
      readonly dimension?: string;
      readonly used?: number;
      readonly limit?: number;
      readonly remaining?: number;
      readonly plan?: string;
      readonly upgradeAvailable?: boolean;
      readonly requiredPlan?: string;
      readonly periodStart?: string;
      readonly periodEnd?: string;
    };
  };
}

interface ReportBody {
  readonly period: { readonly start: string; readonly end: string };
  readonly plan: { readonly code: string; readonly name: string };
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
    readonly reasoningTokens?: number;
    readonly reasoningReported: boolean;
  };
  readonly cost: {
    readonly costNano: number;
    readonly breakdown: Record<string, number>;
  };
  readonly usageEvent: { readonly id: string; readonly costNano: number };
}

describe('the cross-component matrix', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let provider: ProviderDouble;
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
                                                                                       
        AI_TRANSPORT: 'chat',
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    provider = new ProviderDouble();
    provider.install();
  }, 600_000);

  afterAll(async () => {
    provider?.restore();
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  describe('the entitlement group', () => {
    it('E2E-REL-01 a refusal on the base plan is reversed by a verified upgrade', async () => {
      const owner = await tenant('Refusal Co', 'free', 1);
      await usage(owner, FREE_CALLS, FREE_CALL_PRICE);

      const refused = await request(server)
        .post('/v1/meter')
        .set('Authorization', `Bearer ${tokenFor(owner)}`)
        .set('Idempotency-Key', 'refused-call')
        .send({});
      const refusal = refused.body as FailureBody;

      console.log('the refusal at the allowance', refusal);

      expect(refused.status).toBe(402);
      expect(refusal.error.code).toBe('PLAN_LIMIT_EXCEEDED');
      expect(refusal.error.details?.dimension).toBe('api_call');
      expect(refusal.error.details?.used).toBe(FREE_CALLS);
      expect(refusal.error.details?.limit).toBe(FREE_CALLS);
      expect(refusal.error.details?.remaining).toBe(0);
      expect(refusal.error.details?.plan).toBe('free');
      expect(refusal.error.details?.upgradeAvailable).toBe(true);
      expect(refusal.error.details?.requiredPlan).toBe('pro');
      expect(refusal.error.details?.periodStart).toEqual(expect.any(String));

      const applied = await deliver(checkoutCompleted('evt_rel_01_upgrade', owner));
      expect(applied.status).toBe(200);

      const admitted = await request(server)
        .post('/v1/meter')
        .set('Authorization', `Bearer ${tokenFor(owner)}`)
        .set('Idempotency-Key', 'admitted-call')
        .send({});
      const answer = admitted.body as {
        readonly usageEvent: { readonly costNano: number };
        readonly usage: { readonly apiCall: { readonly limit: number } };
      };

      console.log('the same request after the upgrade', answer);

      expect(admitted.status).toBe(201);
                                                                                
      expect(answer.usage.apiCall.limit).toBe(PRO_CALLS);
      expect(answer.usageEvent.costNano).toBe(PRO_CALL_PRICE);
    });

    it('E2E-REL-01 an upgrade re-anchors the period and the earlier event stays where it was', async () => {
      const owner = await tenant('Re-anchor Co', 'free', 1);
      const before = await usage(owner, 1, FREE_CALL_PRICE);
      const earlier = await eventsOf(owner);
      const earlierPeriod = earlier[0]?.periodStart ?? '';

      const applied = await deliver(checkoutCompleted('evt_rel_01_reanchor', owner));
      expect(applied.status).toBe(200);

      const later = await eventsOf(owner);
      const laterReport = await report(tokenFor(owner));

      console.log('the event and the period after the upgrade', {
        event: later[0],
        period: laterReport.period,
      });

      expect(later[0]?.periodStart).toBe(earlierPeriod);

                                                   
      expect(laterReport.period.start).not.toBe(earlierPeriod);
      expect(laterReport.plan.code).toBe('pro');

                                                                                               
      const earlierReport = await report(tokenFor(owner), earlierPeriod);

      expect(earlierReport.dimensions.apiCall.used).toBe(1);
      expect(earlierReport.dimensions.apiCall.costNano).toBe(FREE_CALL_PRICE);
      expect(earlierReport.totals.costNano).toBe(FREE_CALL_PRICE);
      expect(laterReport.dimensions.apiCall.used).toBe(0);
      expect(laterReport.totals.costNano).toBe(0);
      expect(before).toBe(1);
    });

    it('E2E-REL-01 a plan change does not re-price what was already charged', async () => {
      const owner = await tenant('Reprice Co', 'free');
      await usage(owner, 1, FREE_CALL_PRICE);

      await bindProvider(owner, 'sub_rel_01_price', 'cus_rel_01_price');
      const applied = await deliver(
        subscriptionUpdated('evt_rel_01_price', 'sub_rel_01_price', 'cus_rel_01_price'),
      );
      expect(applied.status).toBe(200);

      const metered = await request(server)
        .post('/v1/meter')
        .set('Authorization', `Bearer ${tokenFor(owner)}`)
        .set('Idempotency-Key', 'priced-after-the-change')
        .send({});
      expect(metered.status).toBe(201);

      const stored = await eventsOf(owner);
      const prices = stored.map((event) => event.costNano);
      const versions = await versionsOf(owner);

      console.log('the prices of the two events', { prices, versions });

                                                                                          
      expect(prices).toEqual([FREE_CALL_PRICE, PRO_CALL_PRICE]);
      expect(versions).toEqual(['v1', 'v1']);

                                                           
      const body = await report(tokenFor(owner));
      expect(body.totals.costNano).toBe(FREE_CALL_PRICE + PRO_CALL_PRICE);
    });

    it('E2E-REL-01 a subscription deletion returns the tenant to the base plan without changing the total', async () => {
      const owner = await tenant('Deletion Co', 'pro');
      await usage(owner, 1, PRO_CALL_PRICE);

      const before = await report(tokenFor(owner));
      expect(before.plan.code).toBe('pro');

      await bindProvider(owner, 'sub_rel_01_delete', 'cus_rel_01_delete');
      const applied = await deliver(
        subscriptionDeleted('evt_rel_01_delete', 'sub_rel_01_delete', 'cus_rel_01_delete'),
      );
      expect(applied.status).toBe(200);

      const after = await report(tokenFor(owner));
      const stored = await eventsOf(owner);

      console.log('the report after the deletion', after);

                                                                                         
                                                                                           
                                                                                    
      expect(after.plan.code).toBe('free');
      expect(after.dimensions.apiCall.limit).toBeGreaterThanOrEqual(FREE_CALLS);
      expect(after.dimensions.apiCall.limit).toBeLessThan(PRO_CALLS);
      expect(after.dimensions.aiToken.limit).toBeGreaterThanOrEqual(FREE_TOKENS);
      expect(after.dimensions.aiToken.limit).toBeLessThan(PRO_TOKENS);

                                                                                        
      expect(after.totals.costNano).toBe(before.totals.costNano);
      expect(stored).toHaveLength(1);
      expect(stored[0]?.costNano).toBe(PRO_CALL_PRICE);
    });
  });

  describe('the measurement group', () => {
    it('E2E-REL-02 a reasoning count the transport does not report is recorded as absent', async () => {
      const owner = await tenant('Reasoning Co', 'free');

      const answered = await request(server)
        .post('/v1/generate')
        .set('Authorization', `Bearer ${tokenFor(owner)}`)
        .set('Idempotency-Key', 'completion-without-reasoning')
        .send({ prompt: 'a short question' });
      const body = answered.body as AiBody;

      console.log('the completion', body.usage);

      expect(answered.status).toBe(201);
                                                                          
      expect(body.usage.reasoningReported).toBe(false);
      expect(body.usage.reasoningTokens).toBeUndefined();

      expect(body.cost.costNano).toBe(AI_COST);
      expect(body.cost.breakdown['freshInputNano']).toBe(600 * 300);
      expect(body.cost.breakdown['cachedInputNano']).toBe(640 * 30);
      expect(body.cost.breakdown['outputNano']).toBe(312 * 1500);

                                                                
      const stored = await application.query(
        'SELECT usage_detail FROM usage_events WHERE tenant_id = $1',
        [owner],
      );
      const detail = stored.rows[0]?.['usage_detail'] as {
        readonly reasoningReported?: boolean;
        readonly reasoningTokens?: number;
      };

      console.log('the detail the event carries', detail);

      expect(detail.reasoningReported).toBe(false);
      expect(detail.reasoningTokens).toBeUndefined();

      const published = await report(tokenFor(owner));
      expect(published.dimensions.aiToken.costNano).toBe(AI_COST);
    });

    it('E2E-REL-02 a replayed request returns the stored response verbatim', async () => {
      const owner = await tenant('Replay Co', 'free');
      const key = 'replayed-completion';

      const first = await request(server)
        .post('/v1/generate')
        .set('Authorization', `Bearer ${tokenFor(owner)}`)
        .set('Idempotency-Key', key)
        .send({ prompt: 'a short question' });
      const second = await request(server)
        .post('/v1/generate')
        .set('Authorization', `Bearer ${tokenFor(owner)}`)
        .set('Idempotency-Key', key)
        .send({ prompt: 'a short question' });

      console.log('the second answer', second.body);

      expect(first.status).toBe(201);
      expect(second.status).toBe(201);

                                                             
      expect(second.body).toEqual(first.body);

                                                                         
      const stored = await eventsOf(owner);
      const body = await report(tokenFor(owner));

      expect(stored).toHaveLength(1);
      expect(body.dimensions.aiToken.used).toBe(1552);
      expect(body.totals.costNano).toBe(AI_COST);
    });

    it('E2E-REL-02 two tenants usage interleaved in one period stays separated', async () => {
      const first = await tenant('Interleaved One Co', 'free');
      const second = await tenant('Interleaved Two Co', 'free');

      await request(server)
        .post('/v1/meter')
        .set('Authorization', `Bearer ${tokenFor(first)}`)
        .set('Idempotency-Key', 'interleaved-1')
        .send({});
      await request(server)
        .post('/v1/meter')
        .set('Authorization', `Bearer ${tokenFor(second)}`)
        .set('Idempotency-Key', 'interleaved-2')
        .send({});
      await request(server)
        .post('/v1/meter')
        .set('Authorization', `Bearer ${tokenFor(first)}`)
        .set('Idempotency-Key', 'interleaved-3')
        .send({});

      const firstReport = await report(tokenFor(first));
      const secondReport = await report(tokenFor(second));
      const firstEvents = await eventsOf(first);
      const secondEvents = await eventsOf(second);

      console.log('the two reports', {
        first: firstReport.dimensions.apiCall,
        second: secondReport.dimensions.apiCall,
      });

      expect(firstEvents).toHaveLength(2);
      expect(secondEvents).toHaveLength(1);
      expect(firstReport.dimensions.apiCall.used).toBe(2);
      expect(secondReport.dimensions.apiCall.used).toBe(1);
      expect(firstReport.totals.costNano).toBe(2 * FREE_CALL_PRICE);
      expect(secondReport.totals.costNano).toBe(FREE_CALL_PRICE);

                                                  
      expect(JSON.stringify(firstReport)).not.toContain(secondEvents[0]?.id ?? '');
      expect(JSON.stringify(secondReport)).not.toContain(firstEvents[0]?.id ?? '');

      const all = await application.query(
        "SELECT count(*), sum(cost_nano) FROM usage_events WHERE idempotency_key LIKE 'interleaved-%'",
      );
      expect(firstReport.totals.costNano + secondReport.totals.costNano).toBe(
        Number(all.rows[0]?.['sum']),
      );
    });
  });

     
                                                                              
    
                                                                                             
                                                 
     
  async function tenant(name: string, planCode: string, beganDaysAgo = 0): Promise<string> {
    tenants += 1;
    const created = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, `matrix-${tenants}-${Date.now()}`],
    );
    const id = String(created.rows[0]?.['id']);
    const startedAt = new Date(Date.now() - beganDaysAgo * 24 * 60 * 60 * 1000);
    const endsAt = new Date(startedAt.getTime() + 30 * 24 * 60 * 60 * 1000);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, $2, 'active', $3, $4)`,
      [id, planCode, startedAt, endsAt],
    );
    return id;
  }

                                                                          
  function tokenFor(tenantId: string): string {
    const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, {
      now: () => new Date(),
    }).issue('11111111-1111-4111-8111-111111111111', tenantId, 'owner');
    return issued.token;
  }

                                                                         
  async function usage(tenantId: string, count: number, price: number): Promise<number> {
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
       SELECT $1, 'matrix-' || series, 'matrix-fingerprint-' || series, 'api_call', 'api_call', 1,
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
    return count;
  }

                                               
  async function eventsOf(tenantId: string): Promise<
    readonly {
      readonly id: string;
      readonly costNano: number;
      readonly periodStart: string;
      readonly createdAt: string;
    }[]
  > {
    const answer = await application.query(
      `SELECT id, cost_nano, period_start, created_at FROM usage_events
       WHERE tenant_id = $1 ORDER BY created_at, id`,
      [tenantId],
    );
    return answer.rows.map((row) => ({
      id: String(row['id']),
      costNano: Number(row['cost_nano']),
      periodStart: new Date(row['period_start'] as string).toISOString(),
      createdAt: new Date(row['created_at'] as string).toISOString(),
    }));
  }

                                                        
  async function versionsOf(tenantId: string): Promise<string[]> {
    const answer = await application.query(
      'SELECT pricing_version FROM usage_events WHERE tenant_id = $1 ORDER BY created_at, id',
      [tenantId],
    );
    return answer.rows.map((row) => String(row['pricing_version']));
  }

                                                                                 
  async function report(token: string, period?: string): Promise<ReportBody> {
    const call = request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`);
    if (period !== undefined) {
      call.query({ period });
    }
    const answer = await call;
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

  function subscriptionUpdated(
    eventId: string,
    subscriptionId: string,
    customerId: string,
  ): string {
    return JSON.stringify({
      id: eventId,
      type: 'subscription.updated',
      data: {
        object: {
          id: subscriptionId,
          customer: customerId,
          metadata: { plan_code: 'pro' },
        },
      },
    });
  }

  function subscriptionDeleted(
    eventId: string,
    subscriptionId: string,
    customerId: string,
  ): string {
    return JSON.stringify({
      id: eventId,
      type: 'subscription.deleted',
      data: { object: { id: subscriptionId, customer: customerId } },
    });
  }
});
