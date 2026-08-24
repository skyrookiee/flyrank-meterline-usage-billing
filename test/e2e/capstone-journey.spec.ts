import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { PaymentDouble } from '../helpers/payment-double';
import { ProviderDouble } from '../helpers/provider-double';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { signEvent, WEBHOOK_SECRET } from '../helpers/signed-event';

   
                                                    
  
                                                                                                 
                                                                                                  
                                                                                                 
                                                                                                
                                                                            
  
                                                                                                 
                                                            
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PRICE_ID = 'price_local_plan_pro';
const PROVIDER_KEY = 'meterline-test-ai-provider-key-value-0001';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';

                                                         
const FREE_CALLS = 1000;
                                                                     
const FREE_CALL_PRICE = 2_000_000;

                                                        
const PRO_CALLS = 50_000;
                                                        
const PRO_TOKENS = 5_000_000;
                                                         
const PRO_BUDGET = 2_000_000_000;

const INPUT_TOKENS = 1240;
const CACHED_TOKENS = 640;
const OUTPUT_TOKENS = 312;
const REASONING_TOKENS = 118;

   
                                
  
                                                                                            
                                        
   
const JOURNEY_TABLES = [
  'tenants',
  'users',
  'subscriptions',
  'usage_events',
  'usage_rollups',
  'provider_events',
  'job_runs',
  'reconciliation_issues',
  'alerts',
] as const;

let payment: PaymentDouble;
                                                                             
let ai: ProviderDouble;
                                               
let restoreNetwork: (() => void) | undefined;

   
                                                          
  
                                                                                                
                                                                                         
   
function installDoubles(): () => void {
  const original = globalThis.fetch;
  const scope = globalThis as unknown as { fetch: typeof globalThis.fetch };

  scope.fetch = (input, init) => {
    const address = addressOf(input);
    return address.includes('/v1/checkout/sessions') || address.includes('/v1/subscriptions')
      ? payment.handle(input, init)
      : ai.handle(input, init);
  };

  return () => {
    scope.fetch = original;
  };
}

function addressOf(input: unknown): string {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return (input as { readonly url: string }).url;
}

interface SessionBody {
  readonly accessToken: string;
  readonly user: { readonly id: string; readonly role: string };
  readonly tenant: { readonly id: string };
  readonly subscription: { readonly planCode: string; readonly status: string };
}

interface MeterEvent {
  readonly id: string;
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly costUsd: string;
  readonly idempotencyKey: string;
}

interface MeterBody {
  readonly usageEvent: MeterEvent;
  readonly usage: {
    readonly apiCall: { readonly used: number; readonly limit: number; readonly remaining: number };
    readonly aiToken: { readonly used: number; readonly limit: number; readonly remaining: number };
  };
}

interface GenerateBody {
  readonly completion: {
    readonly content: string;
    readonly finishReason: string;
    readonly model: string;
    readonly providerRequestId: string;
  };
  readonly usage: {
    readonly inputTokens: number;
    readonly cachedInputTokens: number;
    readonly outputTokens: number;
    readonly reasoningTokens?: number;
    readonly reasoningReported: boolean;
  };
  readonly cost: { readonly costNano: number; readonly costUsd: string };
  readonly usageEvent: MeterEvent;
}

interface CatalogueBody {
  readonly plans: readonly {
    readonly code: string;
    readonly pricing: {
      readonly apiCallNano: number;
      readonly freshInputTokenNano: number;
      readonly cachedInputTokenNano: number;
      readonly outputTokenNano: number;
    };
  }[];
}

interface SubscriptionBody {
  readonly planCode: string;
  readonly status: string;
  readonly currentPeriodStart: string;
  readonly currentPeriodEnd: string;
  readonly providerCustomerId?: string;
  readonly providerSubscriptionId?: string;
}

interface EventBody {
  readonly received: boolean;
  readonly eventId: string;
  readonly outcome: string;
  readonly duplicate: boolean;
}

                                                         
interface DimensionReport {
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
    readonly apiCall: DimensionReport;
    readonly aiToken: DimensionReport;
  };
  readonly totalCostNano: number;
  readonly totalCostUsd: string;
  readonly aiCostBudget: {
    readonly limitNano: number;
    readonly usedNano: number;
    readonly remainingNano: number;
  };
}

describe('the capstone journey, end to end', () => {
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
        STRIPE_PLAN_PRICE_ID_PRO: PRICE_ID,
        PUBLIC_BASE_URL: 'http://localhost:3200',
        PORT: String(port),
        NODE_ENV: 'test',
        DATABASE_URL: database.url,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: MIGRATIONS,
        OPENAI_BASE_URL: 'http://localhost:9101/v1',
        OPENAI_API_KEY: PROVIDER_KEY,
        OPENAI_MODEL: 'meterline-double-model',
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    payment = new PaymentDouble();
    ai = new ProviderDouble();
    restoreNetwork = installDoubles();
  }, 600_000);

  afterAll(async () => {
    restoreNetwork?.();
    ai?.restore();
    payment?.restore();
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-RPT-05 shows the report as the sum of the events beside it', async () => {
                                                                                 
    expect(await storeCounts(application)).toEqual(emptyStore());

    const journey = await playJourney(server, payment);

    expect(journey.registration.status).toBe(201);
    expect(journey.registration.body.user.role).toBe('owner');
    expect(journey.registration.body.tenant.id).toBe(journey.tenantId);
    expect(journey.registration.body.subscription.planCode).toBe('free');
    expect(journey.registration.body.subscription.status).toBe('active');

    expect(journey.meter.status).toBe(201);
    expect(journey.meter.body.usageEvent.dimension).toBe('api_call');
    expect(journey.meter.body.usageEvent.quantity).toBe(1);
    expect(journey.meter.body.usageEvent.costNano).toBe(FREE_CALL_PRICE);
    expect(journey.meter.body.usageEvent.costUsd).toBe('0.002000');
    expect(journey.meter.body.usageEvent.idempotencyKey).toBe('capstone-meter');

                                                                     
    expect(journey.meter.body.usage.apiCall.used).toBe(1);
    expect(journey.meter.body.usage.apiCall.limit).toBe(FREE_CALLS);
    expect(journey.meter.body.usage.apiCall.remaining).toBe(FREE_CALLS - 1);

                                                                                             
    expect(journey.meterRepeat.status).toBe(201);
    expect(journey.meterRepeat.body).toEqual(journey.meter.body);

                                                                     
    expect(journey.generation.status).toBe(201);
    expect(journey.generation.body.usage.inputTokens).toBe(INPUT_TOKENS);
    expect(journey.generation.body.usage.cachedInputTokens).toBe(CACHED_TOKENS);
    expect(journey.generation.body.usage.outputTokens).toBe(OUTPUT_TOKENS);
    expect(journey.generation.body.usage.reasoningTokens).toBe(REASONING_TOKENS);
    expect(journey.generation.body.usage.reasoningReported).toBe(true);

                                                                               
    expect(journey.generation.body.cost.costNano).toBe(journey.recomputedCost);
    expect(journey.recomputedCost).toBe(667_200);

    expect(journey.generation.body.usageEvent.dimension).toBe('ai_token');
    expect(journey.generation.body.usageEvent.quantity).toBe(INPUT_TOKENS + OUTPUT_TOKENS);
    expect(journey.generation.body.usageEvent.costNano).toBe(journey.recomputedCost);

                                                                     
    expect(journey.checkout.status).toBe(201);
    expect(journey.checkout.body.planCode).toBe('pro');
    expect(journey.checkout.body.checkoutUrl).toContain(journey.checkout.body.sessionId);

                                                            
    expect(journey.completion.status).toBe(200);
    expect(journey.completion.body.received).toBe(true);
    expect(journey.completion.body.outcome).toBe('applied');
    expect(journey.completion.body.duplicate).toBe(false);

                                                                                     
    expect(journey.subscriptionAfterUpgrade.planCode).toBe('pro');
    expect(journey.subscriptionAfterUpgrade.status).toBe('active');
    expect(journey.subscriptionAfterUpgrade.providerCustomerId).toBe(journey.customerId);
    expect(journey.subscriptionAfterUpgrade.providerSubscriptionId).toBe(journey.subscriptionId);

                                                                   
    expect(journey.reportAfterUpgrade.plan.code).toBe('pro');
    expect(journey.reportAfterUpgrade.plan.name).toBe('Pro');
    expect(journey.reportAfterUpgrade.dimensions.apiCall.limit).toBe(PRO_CALLS);
    expect(journey.reportAfterUpgrade.dimensions.aiToken.limit).toBe(PRO_TOKENS);

    expect(journey.eventPage.status).toBe(200);
    expect(journey.eventPage.body.items).toHaveLength(2);
    expect(journey.eventPage.body.hasMore).toBe(false);
    expect(journey.eventPage.body.items[0]?.dimension).toBe('ai_token');
    expect(journey.eventPage.body.items[1]?.dimension).toBe('api_call');
    expect(journey.eventPage.body.items[0]?.idempotencyKey).toBe('capstone-generate');
    expect(journey.eventPage.body.items[1]?.idempotencyKey).toBe('capstone-meter');
    expect(journey.eventPage.body.items[0]?.periodStart).toBe(
      journey.eventPage.body.items[1]?.periodStart,
    );

    expect(journey.report.status).toBe(200);
    expect(journey.report.body.period.start).toBe(journey.eventPage.body.items[0]?.periodStart);
    expect(journey.report.body.dimensions.apiCall.used).toBe(1);
    expect(journey.report.body.dimensions.apiCall.costNano).toBe(FREE_CALL_PRICE);
    expect(journey.report.body.dimensions.aiToken.used).toBe(INPUT_TOKENS + OUTPUT_TOKENS);
    expect(journey.report.body.dimensions.aiToken.costNano).toBe(journey.recomputedCost);

                                                                               
    const listedCost = journey.eventPage.body.items.reduce((sum, event) => sum + event.costNano, 0);
    expect(listedCost).toBe(FREE_CALL_PRICE + journey.recomputedCost);
    expect(journey.report.body.totalCostNano).toBe(listedCost);
    expect(journey.report.body.totalCostUsd).toBe('0.002667');

                                                                  
    expect(journey.report.body.aiCostBudget.usedNano).toBe(journey.recomputedCost);
    expect(journey.report.body.aiCostBudget.limitNano).toBe(PRO_BUDGET);
    expect(journey.report.body.aiCostBudget.remainingNano).toBe(
      PRO_BUDGET - journey.recomputedCost,
    );

                                                                                         
    expect(await storeCounts(application)).toEqual({
      tenants: 1,
      users: 1,
      subscriptions: 1,
      usage_events: 2,
      usage_rollups: 0,
      provider_events: 1,
      job_runs: 0,
      reconciliation_issues: 0,
      alerts: 0,
    });
  });
});

interface Journey {
                                   
  readonly registration: { readonly status: number; readonly body: SessionBody };
                                                 
  readonly tenantId: string;
                                                
  readonly token: string;
                                           
  readonly meter: { readonly status: number; readonly body: MeterBody };
                                                          
  readonly meterRepeat: { readonly status: number; readonly body: MeterBody };
                                    
  readonly generation: { readonly status: number; readonly body: GenerateBody };
  readonly recomputedCost: number;
                                          
  readonly freePricing: CatalogueBody['plans'][number]['pricing'];
                               
  readonly checkout: { readonly status: number; readonly body: CheckoutBody };
                                                                     
  readonly completion: { readonly status: number; readonly body: EventBody };
                                                                 
  readonly subscriptionAfterUpgrade: SubscriptionBody;
                                                           
  readonly reportAfterUpgrade: ReportBody;
                                                                       
  readonly customerId: string;
                                                                           
  readonly subscriptionId: string;
  readonly report: { readonly status: number; readonly body: ReportBody };
  readonly eventPage: { readonly status: number; readonly body: EventPage };
}

interface EventPage {
  readonly items: readonly {
    readonly id: string;
    readonly dimension: string;
    readonly quantity: number;
    readonly costNano: number;
    readonly costUsd: string;
    readonly periodStart: string;
    readonly periodEnd: string;
    readonly idempotencyKey: string;
    readonly createdAt: string;
  }[];
  readonly nextCursor?: string;
  readonly hasMore: boolean;
}

interface CheckoutBody {
  readonly sessionId: string;
  readonly checkoutUrl: string;
  readonly planCode: string;
}

   
                                                  
  
                                                                                                 
            
   
async function playJourney(server: Server, payment: PaymentDouble): Promise<Journey> {
  const run = Math.random().toString(36).slice(2, 8);
  const customer = `cus_capstone_${run}`;
  const subscription = `sub_capstone_${run}`;

  const registration = await request(server)
    .post('/v1/auth/register')
    .send({
      email: `capstone-${run}-${Date.now()}@example.com`,
      password: PASSWORD,
      tenantName: 'Capstone Co',
    });
  const session = registration.body as SessionBody;
  const token = session.accessToken;

  const metered = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'capstone-meter')
    .send({ metadata: { route: '/v1/answers' } });
  const meteredAgain = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'capstone-meter')
    .send({ metadata: { route: '/v1/answers' } });

  const catalogue = await request(server).get('/v1/plans');
  const plans = (catalogue.body as CatalogueBody).plans;
  const free = plans.find((plan) => plan.code === 'free');
  const pricing = free?.pricing ?? {
    apiCallNano: 0,
    freshInputTokenNano: 0,
    cachedInputTokenNano: 0,
    outputTokenNano: 0,
  };

  const generation = await request(server)
    .post('/v1/generate')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'capstone-generate')
    .send({ prompt: 'How many API calls does the Pro plan allow?' });

  const recomputedCost =
    (INPUT_TOKENS - CACHED_TOKENS) * pricing.freshInputTokenNano +
    CACHED_TOKENS * pricing.cachedInputTokenNano +
    OUTPUT_TOKENS * pricing.outputTokenNano;

  payment.answerSessionWith({
    id: `cs_capstone_${run}`,
    url: `https://checkout.meterline.local/session/cs_capstone_${run}`,
    customer,
  });
  const checkout = await request(server)
    .post('/v1/billing/checkout')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'capstone-checkout')
    .send({ planCode: 'pro' });

  const beforeUpgrade = (
    await request(server).get('/v1/billing/subscription').set('Authorization', `Bearer ${token}`)
  ).body as SubscriptionBody;

  const completion = await deliver(
    server,
    completionEvent(
      session.tenant.id,
      `evt_capstone_${run}`,
      customer,
      subscription,
      beforeUpgrade.currentPeriodStart,
      beforeUpgrade.currentPeriodEnd,
    ),
  );

  const subscriptionAfterUpgrade = (
    await request(server).get('/v1/billing/subscription').set('Authorization', `Bearer ${token}`)
  ).body as SubscriptionBody;
  const reportAfterUpgrade = (
    await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`)
  ).body as ReportBody;

  const report = await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`);
  const eventPage = await request(server)
    .get('/v1/usage/events?limit=100')
    .set('Authorization', `Bearer ${token}`);

  return {
    registration: { status: registration.status, body: session },
    tenantId: session.tenant.id,
    token,
    meter: { status: metered.status, body: metered.body as MeterBody },
    meterRepeat: { status: meteredAgain.status, body: meteredAgain.body as MeterBody },
    generation: { status: generation.status, body: generation.body as GenerateBody },
    recomputedCost,
    freePricing: pricing,
    checkout: { status: checkout.status, body: checkout.body as CheckoutBody },
    completion: { status: completion.status, body: completion.body as EventBody },
    subscriptionAfterUpgrade,
    reportAfterUpgrade,
    customerId: customer,
    subscriptionId: subscription,
    report: { status: report.status, body: report.body as ReportBody },
    eventPage: { status: eventPage.status, body: eventPage.body as EventPage },
  };
}

                                                                          
function completionEvent(
  tenantId: string,
  eventId: string,
  customerId: string,
  subscriptionId: string,
  periodStart: string,
  periodEnd: string,
): string {
  return JSON.stringify({
    id: eventId,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_${eventId}`,
        customer: customerId,
        subscription: subscriptionId,
        current_period_start: Math.floor(Date.parse(periodStart) / 1000),
        current_period_end: Math.floor(Date.parse(periodEnd) / 1000),
        line_items: [{ price: PRICE_ID, quantity: 1 }],
        metadata: { tenantId, planCode: 'pro' },
      },
    },
  });
}

async function deliver(
  server: Server,
  body: string,
  signature?: string,
): Promise<request.Response> {
  const timestamp = Math.floor(Date.now() / 1000);
  return request(server)
    .post('/v1/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('Stripe-Signature', signature ?? signEvent(WEBHOOK_SECRET, timestamp, body))
    .send(body);
}

async function storeCounts(store: DatabaseClient): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const table of JOURNEY_TABLES) {
    const answer = await store.query(`SELECT count(*) AS count FROM ${table}`);
    counts[table] = Number(answer.rows[0]?.['count']);
  }
  return counts;
}

                                                           
function emptyStore(): Record<string, number> {
  return Object.fromEntries(JOURNEY_TABLES.map((table) => [table, 0]));
}
