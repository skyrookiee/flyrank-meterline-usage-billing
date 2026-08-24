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

   
                                                    
  
                                                                                                 
                                                                                                  
                                                                                                 
                                                                                                
                                                                            
  
                                                                                                 
                                                            
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PRICE_ID = 'price_local_plan_pro';
const PROVIDER_KEY = 'meterline-test-ai-provider-key-value-0001';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';

                                                         
const FREE_CALLS = 1000;
                                                                     
const FREE_CALL_PRICE = 2_000_000;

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

  it('E2E-RPT-05 registers, meters, and asks the AI for a completion', async () => {
                                                                                 
    expect(await storeCounts(application)).toEqual(emptyStore());

    const journey = await playJourney(server);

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

                                                                                         
    expect(await storeCounts(application)).toEqual({
      tenants: 1,
      users: 1,
      subscriptions: 1,
      usage_events: 2,
      usage_rollups: 0,
      provider_events: 0,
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
}

   
                                                  
  
                                                                                                 
            
   
async function playJourney(server: Server): Promise<Journey> {
  const run = Math.random().toString(36).slice(2, 8);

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

  return {
    registration: { status: registration.status, body: session },
    tenantId: session.tenant.id,
    token,
    meter: { status: metered.status, body: metered.body as MeterBody },
    meterRepeat: { status: meteredAgain.status, body: meteredAgain.body as MeterBody },
    generation: { status: generation.status, body: generation.body as GenerateBody },
    recomputedCost,
    freePricing: pricing,
  };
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
