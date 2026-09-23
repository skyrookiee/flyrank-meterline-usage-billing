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
                                                        
const PRO_CALLS = 50_000;
                                                                    
const PRO_CALL_PRICE = 1_000_000;
                                                                 
const FRESH_INPUT_PRICE = 300;
                                                                  
const CACHED_INPUT_PRICE = 30;
                                                            
const OUTPUT_PRICE = 1500;

const INPUT_TOKENS = 1240;
const CACHED_TOKENS = 640;
const OUTPUT_TOKENS = 312;
const REASONING_TOKENS = 118;

let provider: PaymentDouble;
                                                                             
let ai: ProviderDouble;
                                               
let restoreNetwork: (() => void) | undefined;

   
                                                          
  
                                                                                                
                                                                                         
   
function installDoubles(): () => void {
  const original = globalThis.fetch;
  const scope = globalThis as unknown as { fetch: typeof globalThis.fetch };

  scope.fetch = (input, init) => {
    const address = addressOf(input);
    return address.includes('/v1/checkout/sessions') || address.includes('/v1/subscriptions')
      ? provider.handle(input, init)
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

interface CataloguePlan {
  readonly code: string;
  readonly name: string;
  readonly monthlyApiCallLimit: number;
  readonly monthlyAiTokenLimit: number;
  readonly monthlyCostBudgetNano: number;
  readonly pricing: {
    readonly version: string;
    readonly apiCallNano: number;
    readonly freshInputTokenNano: number;
    readonly cachedInputTokenNano: number;
    readonly outputTokenNano: number;
  };
}

interface CatalogueBody {
  readonly plans: readonly CataloguePlan[];
}

interface ReportBody {
  readonly plan: { readonly code: string };
  readonly dimensions: {
    readonly apiCall: { readonly used: number; readonly limit: number; readonly costNano: number };
    readonly aiToken: { readonly used: number; readonly limit: number; readonly costNano: number };
  };
  readonly totals: { readonly costNano: number };
  readonly budget: { readonly limitNano: number; readonly remainingNano: number };
}

interface SubscriptionBody {
  readonly planCode: string;
  readonly status: string;
  readonly providerCustomerId?: string;
  readonly providerSubscriptionId?: string;
}

interface EventBody {
  readonly received: boolean;
  readonly eventId: string;
  readonly outcome: string;
  readonly duplicate: boolean;
}

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: Record<string, unknown>;
  };
}

                                                                                      
interface JourneySummary {
  readonly registrationStatus: number;
  readonly catalogueStatus: number;
  readonly unsellableStatus: number;
  readonly unsellableCode: string;
  readonly checkoutStatus: number;
  readonly beforeUpgrade: string;
  readonly completionOutcome: string;
  readonly afterUpgrade: string;
  readonly allowancesAfterUpgrade: string;
  readonly recomputedBill: number;
  readonly reportedBill: number;
  readonly replayOutcome: string;
  readonly replayDuplicate: boolean;
  readonly forgeryCodes: readonly string[];
  readonly unknownTenantOutcome: string;
  readonly deletionOutcome: string;
  readonly afterCancellation: string;
  readonly refusedStatus: number;
  readonly refusedCode: string;
  readonly recoveredStatus: number;
  readonly receipts: number;
}

describe('the payment journey, end to end', () => {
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
        PAYMENT_PROVIDER: 'standin',
        STRIPE_HOST: 'localhost',
        STRIPE_PORT: '9100',
        STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
        STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
        STRIPE_PLAN_PRICE_ID_PRO: PRICE_ID,
        PUBLIC_BASE_URL: 'http://localhost:3200',
        PORT: String(port),
        NODE_ENV: 'test',
        DATABASE_URL: database.url,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: MIGRATIONS,
        AI_MODE: 'live',
        OPENAI_BASE_URL: 'http://localhost:9101/v1',
        OPENAI_API_KEY: PROVIDER_KEY,
        OPENAI_MODEL: 'meterline-double-model',
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    provider = new PaymentDouble();
    ai = new ProviderDouble();
    restoreNetwork = installDoubles();
  }, 600_000);

  afterAll(async () => {
    restoreNetwork?.();
    ai?.restore();
    provider?.restore();
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-PAY-08 plays the whole journey from an empty store', async () => {
    const journey = await playJourney(server, application);
    const summary = summarise(journey);

    expect(journey.registration.status).toBe(201);
    expect(journey.registration.body.user.role).toBe('owner');
    expect(journey.registration.body.subscription.planCode).toBe('free');
    expect(journey.registration.body.subscription.status).toBe('active');

    expect(journey.catalogue.status).toBe(200);
    expect(journey.catalogue.body.plans.map((plan) => plan.code)).toEqual(['free', 'pro']);
    const pro = journey.catalogue.body.plans.find((plan) => plan.code === 'pro');
    expect(pro?.monthlyApiCallLimit).toBe(PRO_CALLS);
    expect(pro?.pricing.apiCallNano).toBe(PRO_CALL_PRICE);
    expect(pro?.pricing.freshInputTokenNano).toBe(FRESH_INPUT_PRICE);
    expect(pro?.pricing.cachedInputTokenNano).toBe(CACHED_INPUT_PRICE);
    expect(pro?.pricing.outputTokenNano).toBe(OUTPUT_PRICE);

                                                                                
    expect(journey.unsellable.status).toBe(400);
    expect(journey.unsellable.body.error.code).toBe('INVALID_PLAN');
    expect(journey.providerCallsAfterUnsellable).toBe(0);

    expect(journey.checkout.status).toBe(201);
    expect(journey.checkout.body.planCode).toBe('pro');
    expect(journey.providerRequest?.body['line_items']).toEqual([{ price: PRICE_ID, quantity: 1 }]);
    expect(journey.providerRequest?.body['metadata']).toEqual({
      tenantId: journey.registration.body.tenant.id,
      planCode: 'pro',
    });

                                                                         
    expect(journey.beforeUpgrade.planCode).toBe('free');
    expect(journey.beforeUpgrade.status).toBe('active');
    expect(journey.beforeReport.dimensions.apiCall.limit).toBe(FREE_CALLS);

    expect(journey.completion.outcome).toBe('applied');
    expect(journey.completion.duplicate).toBe(false);
    expect(journey.afterUpgrade.planCode).toBe('pro');
    expect(journey.afterUpgrade.status).toBe('active');
    expect(journey.afterUpgrade.providerCustomerId).toBe(journey.customerId);
    expect(journey.afterUpgrade.providerSubscriptionId).toBe(journey.subscriptionId);
    expect(journey.afterReport.dimensions.apiCall.limit).toBe(PRO_CALLS);
    expect(journey.afterReport.plan.code).toBe('pro');

    expect(journey.recomputedBill).toBe(journey.afterReport.totals.costNano);
    expect(journey.recomputedBill).toBe(
      PRO_CALL_PRICE +
        (INPUT_TOKENS - CACHED_TOKENS) * FRESH_INPUT_PRICE +
        CACHED_TOKENS * CACHED_INPUT_PRICE +
        OUTPUT_TOKENS * OUTPUT_PRICE,
    );
    expect(REASONING_TOKENS).toBeLessThan(OUTPUT_TOKENS);

    expect(journey.replay.outcome).toBe('duplicate');
    expect(journey.replay.duplicate).toBe(true);
    expect(journey.receiptsAfterReplay).toBe(1);
    expect(journey.afterReplay.planCode).toBe(journey.afterUpgrade.planCode);
    expect(journey.afterReplayReport.totals.costNano).toBe(journey.afterReport.totals.costNano);

                                                                                    
    expect(journey.forgeries.map((answer) => answer.status)).toEqual([400, 400, 400]);
    expect(journey.forgeries.map((answer) => answer.body.error.details?.['reason'])).toEqual([
      'signature_mismatch',
      'out_of_tolerance',
      'signature_mismatch',
    ]);
    expect(journey.receiptsAfterForgeries).toBe(1);
    expect(journey.afterForgeries.planCode).toBe(journey.afterUpgrade.planCode);

                                                                          
    expect(journey.unknownTenant.outcome).toBe('ignored');
    expect(journey.afterUnknownTenant.planCode).toBe(journey.afterUpgrade.planCode);

    expect(journey.deletion.outcome).toBe('applied');
    expect(journey.afterCancellation.planCode).toBe('free');
    expect(journey.afterCancellation.status).toBe('canceled');
    expect(journey.afterCancellation.providerSubscriptionId).toBe(journey.subscriptionId);
    expect(journey.afterCancellationReport.dimensions.apiCall.limit).toBe(FREE_CALLS);

                                                                                      
    expect(journey.refused.status).toBe(402);
    expect(journey.refused.body.error.code).toBe('PLAN_INACTIVE');
    expect(journey.refused.body.error.details?.['status']).toBe('canceled');
    expect(journey.refused.body.error.details?.['plan']).toBe('free');
    expect(journey.usageEventsAfterRefusal).toBe(journey.usageEventsBeforeRefusal);

                                                                                      
    expect(journey.recovered.status).toBe(201);
    expect(journey.usageEventsAfterRecovery).toBe(journey.usageEventsBeforeRefusal + 1);

                                                     
    expect(journey.secondTenantPlan).toBe('pro');
    expect(journey.firstTenantAfterSecond.planCode).toBe('pro');
    expect(journey.firstTenantAfterSecond.status).toBe('active');

                                                                                         
                                                                                            
                                                                                     
                                                   
    expect(journey.receiptsAtTheEnd).toBe(6);
    expect(journey.cardDetails).toBe(0);
    expect(journey.storedSecrets).toBe(0);

    expect(summary.recomputedBill).toBe(journey.recomputedBill);
  });

  it('E2E-PAY-09 refuses the cancelled tenant and lets it recover', async () => {
    const journey = await playJourney(server, application);

    expect(journey.refused.status).toBe(402);
    expect(journey.refused.body.error.code).toBe('PLAN_INACTIVE');
    expect(journey.refused.body.error.details).toEqual({ status: 'canceled', plan: 'free' });
    expect(journey.usageEventsAfterRefusal).toBe(journey.usageEventsBeforeRefusal);
    expect(journey.recovered.status).toBe(201);
  });

  it('is repeatable against a second prepared store', async () => {
    const secondDatabase = startTestDatabase();
    const secondApplication = new DatabaseClient({
      url: secondDatabase.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    let secondService: RunningService | undefined;

    try {
      await new MigrationRunner(secondApplication, readMigrations(MIGRATIONS)).apply();
      const port = await reserveFreePort();
      secondService = await startService({
        env: {
          JWT_SECRET: SIGNING_SECRET,
          STRIPE_PROTOCOL: 'http',
          PAYMENT_PROVIDER: 'standin',
          STRIPE_HOST: 'localhost',
          STRIPE_PORT: '9100',
          STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
          STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
          STRIPE_PLAN_PRICE_ID_PRO: PRICE_ID,
          PUBLIC_BASE_URL: 'http://localhost:3200',
          PORT: String(port),
          NODE_ENV: 'test',
          DATABASE_URL: secondDatabase.url,
          DATABASE_STATEMENT_TIMEOUT_MS: '15000',
          MIGRATIONS_DIR: MIGRATIONS,
          AI_MODE: 'live',
          OPENAI_BASE_URL: 'http://localhost:9101/v1',
          OPENAI_API_KEY: PROVIDER_KEY,
          OPENAI_MODEL: 'meterline-double-model',
        },
        exit: jest.fn(),
      });

      const second = await playJourney(
        secondService.app.getHttpServer() as Server,
        secondApplication,
      );
      const first = await playJourney(server, application);

      expect(summarise(second)).toEqual(summarise(first));
    } finally {
      await secondService?.app.close().catch(() => undefined);
      await secondApplication?.close().catch(() => undefined);
      secondDatabase?.stop();
    }
  }, 900_000);
});

interface Journey {
                                                                             
  readonly customerId: string;
                                                                                 
  readonly subscriptionId: string;
  readonly registration: { readonly status: number; readonly body: SessionBody };
  readonly catalogue: { readonly status: number; readonly body: CatalogueBody };
  readonly unsellable: { readonly status: number; readonly body: FailureBody };
  readonly providerCallsAfterUnsellable: number;
  readonly checkout: { readonly status: number; readonly body: { readonly planCode: string } };
  readonly providerRequest: { readonly body: Record<string, unknown> } | undefined;
  readonly beforeUpgrade: SubscriptionBody;
  readonly beforeReport: ReportBody;
  readonly completion: EventBody;
  readonly afterUpgrade: SubscriptionBody;
  readonly afterReport: ReportBody;
  readonly recomputedBill: number;
  readonly replay: EventBody;
  readonly receiptsAfterReplay: number;
  readonly afterReplay: SubscriptionBody;
  readonly afterReplayReport: ReportBody;
  readonly forgeries: readonly { readonly status: number; readonly body: FailureBody }[];
  readonly receiptsAfterForgeries: number;
  readonly afterForgeries: SubscriptionBody;
  readonly unknownTenant: EventBody;
  readonly afterUnknownTenant: SubscriptionBody;
  readonly deletion: EventBody;
  readonly afterCancellation: SubscriptionBody;
  readonly afterCancellationReport: ReportBody;
  readonly refused: { readonly status: number; readonly body: FailureBody };
  readonly usageEventsBeforeRefusal: number;
  readonly usageEventsAfterRefusal: number;
  readonly recovered: { readonly status: number };
  readonly usageEventsAfterRecovery: number;
  readonly secondTenantPlan: string;
  readonly firstTenantAfterSecond: SubscriptionBody;
  readonly receiptsAtTheEnd: number;
  readonly cardDetails: number;
  readonly storedSecrets: number;
}

function completionEvent(
  tenantId: string,
  eventId: string,
  customerId: string,
  subscriptionId: string,
): string {
  return JSON.stringify({
    id: eventId,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_${eventId}`,
        customer: customerId,
        subscription: subscriptionId,
        line_items: [{ price: PRICE_ID, quantity: 1 }],
        metadata: { tenantId, planCode: 'pro' },
      },
    },
  });
}

function deletionEvent(eventId: string, customerId: string, subscriptionId: string): string {
  return JSON.stringify({
    id: eventId,
    type: 'customer.subscription.deleted',
    data: { object: { id: subscriptionId, customer: customerId } },
  });
}

                                                                
function unknownTenantEvent(eventId: string): string {
  return JSON.stringify({
    id: eventId,
    type: 'subscription.updated',
    data: { object: { id: 'sub_nobody_0001', customer: 'cus_nobody_0001' } },
  });
}

async function playJourney(server: Server, store: DatabaseClient): Promise<Journey> {
  const run = Math.random().toString(36).slice(2, 8);
  const receiptsBefore = await receiptCount(store);
                                                                                            
                                                                                                
                                                                                     
  const customer = `cus_journey_${run}`;
  const subscription = `sub_journey_${run}`;
  const secondCustomer = `cus_journey_two_${run}`;
  const secondSubscription = `sub_journey_two_${run}`;

  const registration = await request(server)
    .post('/v1/auth/register')
    .send({
      email: `journey-${Date.now()}-${Math.round(Math.random() * 1_000_000)}@example.com`,
      password: PASSWORD,
      tenantName: 'Journey Co',
    });
  const session = registration.body as SessionBody;
  const token = session.accessToken;
  const tenantId = session.tenant.id;

  const catalogue = await request(server).get('/v1/plans');
  const catalogueBody = catalogue.body as CatalogueBody;

  const callsBeforeUnsellable = provider.calls;
  const unsellable = await request(server)
    .post('/v1/billing/checkout')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-unsellable')
    .send({ planCode: 'free' });
  const providerCallsAfterUnsellable = provider.calls - callsBeforeUnsellable;

  provider.answerSessionWith({
    id: `cs_journey_${run}`,
    url: `https://checkout.meterline.local/session/cs_journey_${run}`,
    customer,
  });
  const checkout = await request(server)
    .post('/v1/billing/checkout')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-checkout')
    .send({ planCode: 'pro' });
  const providerRequest = provider.lastRequest;

  const beforeUpgrade = (
    await request(server).get('/v1/billing/subscription').set('Authorization', `Bearer ${token}`)
  ).body as SubscriptionBody;
  const beforeReport = (
    await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`)
  ).body as ReportBody;

  const completion = (
    await deliver(
      server,
      completionEvent(tenantId, `evt_journey_completion_${run}`, customer, subscription),
    )
  ).body as EventBody;
  const afterUpgrade = (
    await request(server).get('/v1/billing/subscription').set('Authorization', `Bearer ${token}`)
  ).body as SubscriptionBody;
  expect(completion.outcome).toBe('applied');
  expect(afterUpgrade.planCode).toBe('pro');
  expect(afterUpgrade.providerSubscriptionId).toBe(subscription);

  await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-metered')
    .send({});
  await request(server)
    .post('/v1/generate')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-generated')
    .send({ prompt: 'How many calls does the Pro plan allow?' });

  const afterReport = (
    await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`)
  ).body as ReportBody;
  const pro = catalogueBody.plans.find((plan) => plan.code === 'pro');
  const recomputedBill =
    (pro?.pricing.apiCallNano ?? 0) +
    (INPUT_TOKENS - CACHED_TOKENS) * (pro?.pricing.freshInputTokenNano ?? 0) +
    CACHED_TOKENS * (pro?.pricing.cachedInputTokenNano ?? 0) +
    OUTPUT_TOKENS * (pro?.pricing.outputTokenNano ?? 0);

  const replay = (
    await deliver(
      server,
      completionEvent(tenantId, `evt_journey_completion_${run}`, customer, subscription),
    )
  ).body as EventBody;
  const receiptsAfterReplay = (await receiptCount(store)) - receiptsBefore;
  const afterReplay = (
    await request(server).get('/v1/billing/subscription').set('Authorization', `Bearer ${token}`)
  ).body as SubscriptionBody;
  const afterReplayReport = (
    await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`)
  ).body as ReportBody;

  const body = completionEvent(tenantId, `evt_journey_completion_${run}`, customer, subscription);
  const forged = signEvent(WEBHOOK_SECRET, Math.floor(Date.now() / 1000), body);
  const stale = signEvent(WEBHOOK_SECRET, Math.floor(Date.now() / 1000) - 3600, body);
                                                                                              
                                                       
  const reserialised = JSON.stringify(JSON.parse(body), null, 2);
  const forgeries = [
    await deliver(server, body, corrupted(forged)),
    await deliver(server, body, stale),
    await deliver(server, reserialised, forged),
  ];
  const receiptsAfterForgeries = (await receiptCount(store)) - receiptsBefore;
  expect(forgeries.map((answer) => answer.status)).toEqual([400, 400, 400]);
  const afterForgeries = (
    await request(server).get('/v1/billing/subscription').set('Authorization', `Bearer ${token}`)
  ).body as SubscriptionBody;

  const unknownTenant = (await deliver(server, unknownTenantEvent(`evt_journey_unknown_${run}`)))
    .body as EventBody;
  const afterUnknownTenant = (
    await request(server).get('/v1/billing/subscription').set('Authorization', `Bearer ${token}`)
  ).body as SubscriptionBody;

                                                                                        
  const updated = (
    await deliver(
      server,
      JSON.stringify({
        id: `evt_journey_updated_${run}`,
        type: 'customer.subscription.updated',
        data: {
          object: {
            id: subscription,
            customer,
            status: 'past_due',
            metadata: { plan_code: 'pro' },
          },
        },
      }),
    )
  ).body as EventBody;
  const afterUpdate = (
    await request(server).get('/v1/billing/subscription').set('Authorization', `Bearer ${token}`)
  ).body as SubscriptionBody;
  expect(updated.outcome).toBe('applied');
  expect(afterUpdate.status).toBe('past_due');

  const deletion = (
    await deliver(server, deletionEvent(`evt_journey_deletion_${run}`, customer, subscription))
  ).body as EventBody;
  const afterCancellation = (
    await request(server).get('/v1/billing/subscription').set('Authorization', `Bearer ${token}`)
  ).body as SubscriptionBody;
  expect(deletion.outcome).toBe('applied');
  expect(afterCancellation.planCode).toBe('free');
  expect(afterCancellation.status).toBe('canceled');
  const afterCancellationReport = (
    await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`)
  ).body as ReportBody;

  const usageEventsBeforeRefusal = await usageCount(store, tenantId);
  const refused = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-after-cancellation')
    .send({});
  const usageEventsAfterRefusal = await usageCount(store, tenantId);

  const secondCheckout = await request(server)
    .post('/v1/billing/checkout')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-checkout-again')
    .send({ planCode: 'pro' });
  expect(secondCheckout.status).toBe(201);
  await deliver(
    server,
    completionEvent(tenantId, `evt_journey_completion_again_${run}`, customer, subscription),
  );
  const recovered = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-after-cancellation')
    .send({});
  const usageEventsAfterRecovery = await usageCount(store, tenantId);

  const secondRegistration = await request(server)
    .post('/v1/auth/register')
    .send({
      email: `second-${Date.now()}-${Math.round(Math.random() * 1_000_000)}@example.com`,
      password: PASSWORD,
      tenantName: 'Second Journey Co',
    });
  const secondSession = secondRegistration.body as SessionBody;
  provider.answerSessionWith({
    id: `cs_journey_two_${run}`,
    url: `https://checkout.meterline.local/session/cs_journey_two_${run}`,
    customer: secondCustomer,
  });
  await request(server)
    .post('/v1/billing/checkout')
    .set('Authorization', `Bearer ${secondSession.accessToken}`)
    .set('Idempotency-Key', 'journey-second-tenant')
    .send({ planCode: 'pro' });
  await deliver(
    server,
    completionEvent(
      secondSession.tenant.id,
      `evt_journey_second_tenant_${run}`,
      secondCustomer,
      secondSubscription,
    ),
  );
  const secondTenantPlan = (
    (
      await request(server)
        .get('/v1/billing/subscription')
        .set('Authorization', `Bearer ${secondSession.accessToken}`)
    ).body as SubscriptionBody
  ).planCode;
  const firstTenantAfterSecond = (
    await request(server).get('/v1/billing/subscription').set('Authorization', `Bearer ${token}`)
  ).body as SubscriptionBody;

  const receiptsAtTheEnd = (await receiptCount(store)) - receiptsBefore;
  const cardDetails = await countMatching(store, 'card_number');
  const storedSecrets = await countMatching(store, WEBHOOK_SECRET);

  return {
    customerId: customer,
    subscriptionId: subscription,
    registration: { status: registration.status, body: session },
    catalogue: { status: catalogue.status, body: catalogueBody },
    unsellable: { status: unsellable.status, body: unsellable.body as FailureBody },
    providerCallsAfterUnsellable,
    checkout: { status: checkout.status, body: checkout.body as { planCode: string } },
    providerRequest,
    beforeUpgrade,
    beforeReport,
    completion,
    afterUpgrade,
    afterReport,
    recomputedBill,
    replay,
    receiptsAfterReplay,
    afterReplay,
    afterReplayReport,
    forgeries: forgeries.map((answer) => ({
      status: answer.status,
      body: answer.body as FailureBody,
    })),
    receiptsAfterForgeries,
    afterForgeries,
    unknownTenant,
    afterUnknownTenant,
    deletion,
    afterCancellation,
    afterCancellationReport,
    refused: { status: refused.status, body: refused.body as FailureBody },
    usageEventsBeforeRefusal,
    usageEventsAfterRefusal,
    recovered: { status: recovered.status },
    usageEventsAfterRecovery,
    secondTenantPlan,
    firstTenantAfterSecond,
    receiptsAtTheEnd,
    cardDetails,
    storedSecrets,
  };
}

                                                           
function corrupted(signature: string): string {
  return signature.replace(/v1=(.)/, (_match, first: string) => `v1=${first === '0' ? '1' : '0'}`);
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

async function receiptCount(store: DatabaseClient): Promise<number> {
  const answer = await store.query('SELECT count(*) AS count FROM provider_events');
  return Number(answer.rows[0]?.['count']);
}

async function usageCount(store: DatabaseClient, tenantId: string): Promise<number> {
  const answer = await store.query(
    'SELECT count(*) AS count FROM usage_events WHERE tenant_id = $1',
    [tenantId],
  );
  return Number(answer.rows[0]?.['count']);
}

                                                                    
async function countMatching(store: DatabaseClient, value: string): Promise<number> {
  const answer = await store.query(
    `SELECT count(*) AS count
       FROM provider_events
      WHERE payload::text LIKE $1
         OR payload::text LIKE $2`,
    [`%${value}%`, `%${PROVIDER_KEY}%`],
  );
  return Number(answer.rows[0]?.['count']);
}

                                                                     
function summarise(journey: Journey): JourneySummary {
  return {
    registrationStatus: journey.registration.status,
    catalogueStatus: journey.catalogue.status,
    unsellableStatus: journey.unsellable.status,
    unsellableCode: journey.unsellable.body.error.code,
    checkoutStatus: journey.checkout.status,
    beforeUpgrade: journey.beforeUpgrade.planCode,
    completionOutcome: journey.completion.outcome,
    afterUpgrade: journey.afterUpgrade.planCode,
    allowancesAfterUpgrade: String(journey.afterReport.dimensions.apiCall.limit),
    recomputedBill: journey.recomputedBill,
    reportedBill: journey.afterReport.totals.costNano,
    replayOutcome: journey.replay.outcome,
    replayDuplicate: journey.replay.duplicate,
    forgeryCodes: journey.forgeries.map((answer) => answer.body.error.code),
    unknownTenantOutcome: journey.unknownTenant.outcome,
    deletionOutcome: journey.deletion.outcome,
    afterCancellation: journey.afterCancellation.planCode,
    refusedStatus: journey.refused.status,
    refusedCode: journey.refused.body.error.code,
    recoveredStatus: journey.recovered.status,
    receipts: journey.receiptsAtTheEnd,
  };
}
