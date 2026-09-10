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
import { captureLogLines, parseLogLines } from '../helpers/log-capture';
import { PaymentDouble } from '../helpers/payment-double';
import { ProviderDouble } from '../helpers/provider-double';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { signEvent, WEBHOOK_SECRET, aWrongDigest } from '../helpers/signed-event';

   
                                                    
  
                                                                                                 
                                                                                                  
                                                                                                 
                                                                                                
                                                                            
  
                                                                                                 
                                                            
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PRICE_ID = 'price_local_plan_pro';
const PROVIDER_KEY = 'meterline-test-ai-provider-key-value-0001';
const PAYMENT_KEY = 'meterline-test-payment-key-value-0001';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';
                                                           
const LIFETIME = 86_400;

                                                         
const FREE_CALLS = 1000;
                                                                     
const FREE_CALL_PRICE = 2_000_000;

                                                        
const PRO_CALLS = 50_000;
                                                        
const PRO_TOKENS = 5_000_000;
                                                         
const FREE_TOKENS = 100_000;
                                                         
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
  let journey: Journey;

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
      env: serviceEnv(database.url, port),
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    payment = new PaymentDouble();
    ai = new ProviderDouble();
    restoreNetwork = installDoubles();

    expect(await storeCounts(application)).toEqual(emptyStore());
    journey = await playJourney(server, application, payment);
  }, 600_000);

  afterAll(async () => {
    restoreNetwork?.();
    ai?.restore();
    payment?.restore();
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-RPT-05 shows the store and the log carry no secret', async () => {
    expect(journey.registration.status).toBe(201);
    expect(journey.registration.body.accessToken).toBeTruthy();
    expect(journey.registration.body.user.id).toBeTruthy();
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
                                                                                         
                                                                                
    expect(journey.reportAfterUpgrade.dimensions.apiCall.limit).toBeGreaterThan(FREE_CALLS);
    expect(journey.reportAfterUpgrade.dimensions.apiCall.limit).toBeLessThanOrEqual(PRO_CALLS);
    expect(journey.reportAfterUpgrade.dimensions.aiToken.limit).toBeGreaterThan(FREE_TOKENS);
    expect(journey.reportAfterUpgrade.dimensions.aiToken.limit).toBeLessThanOrEqual(PRO_TOKENS);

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

    expect(journey.trigger.status).toBe(202);
    expect(journey.trigger.body.jobName).toBe('usage-rollup');
    expect(journey.trigger.body.runId).toBeTruthy();

    expect(journey.run.id).toBe(journey.trigger.body.runId);
    expect(journey.run.jobName).toBe('usage-rollup');
    expect(journey.run.status).toBe('succeeded');
    expect(journey.run.finishedAt).not.toBeNull();
    expect(journey.run.errorCode).toBeNull();

                                                                                              
                                    
    expect(journey.reportAfterRollup.period).toEqual(journey.report.body.period);
    expect(journey.reportAfterRollup.plan).toEqual(journey.report.body.plan);
    expect(journey.reportAfterRollup.dimensions).toEqual(journey.report.body.dimensions);
    expect(journey.reportAfterRollup.totalCostNano).toBe(journey.report.body.totalCostNano);
    expect(journey.reportAfterRollup.aiCostBudget).toEqual(journey.report.body.aiCostBudget);

    expect(journey.rollupRows).toHaveLength(2);
    const apiRollup = journey.rollupRows.find((row) => row.usage_dimension === 'api_call');
    const tokenRollup = journey.rollupRows.find((row) => row.usage_dimension === 'ai_token');
    expect(apiRollup?.quantity).toBe(journey.report.body.dimensions.apiCall.used);
    expect(apiRollup?.cost_nano).toBe(journey.report.body.dimensions.apiCall.costNano);
    expect(tokenRollup?.quantity).toBe(journey.report.body.dimensions.aiToken.used);
    expect(tokenRollup?.cost_nano).toBe(journey.report.body.dimensions.aiToken.costNano);

    expect(journey.reconcileTrigger.status).toBe(202);
    expect(journey.reconcileTrigger.body.jobName).toBe('subscription-reconciliation');
    expect(journey.reconcileRun.id).toBe(journey.reconcileTrigger.body.runId);
    expect(journey.reconcileRun.status).toBe('succeeded');

                                                                         
    expect(journey.issues.status).toBe(200);
    expect(journey.issues.body.items).toHaveLength(1);
    expect(journey.issues.body.items[0]?.tenantId).toBe(journey.tenantId);
    expect(journey.issues.body.items[0]?.issueType).toBe('status_mismatch');
    expect(journey.issues.body.items[0]?.status).toBe('open');
    expect(journey.issues.body.items[0]?.expectedState['status']).toBe('active');
    expect(journey.issues.body.items[0]?.actualState['status']).toBe('past_due');

                                       
    expect(journey.alerts.status).toBe(200);
    expect(journey.alerts.body.items).toHaveLength(1);
    expect(journey.alerts.body.items[0]?.tenantId).toBe(journey.tenantId);
    expect(journey.alerts.body.items[0]?.type).toBe('reconciliation_mismatch');
    expect(journey.alerts.body.items[0]?.severity).toBe('warning');
    expect(journey.alerts.body.items[0]?.message).toContain('the status');

                                                                       
    expect(journey.subscriptionAfter).toBe(journey.subscriptionBefore);

                                                                     
    expect(journey.secondTrigger.status).toBe(202);
    expect(journey.secondRun.id).toBe(journey.secondTrigger.body.runId);
    expect(journey.secondRun.status).toBe('succeeded');

    expect(journey.issuesAfterSecondRun.items).toHaveLength(1);
    expect(journey.issuesAfterSecondRun.items[0]?.id).toBe(journey.issues.body.items[0]?.id);
    expect(journey.issuesAfterSecondRun.items[0]?.status).toBe('open');
    expect(journey.alertsAfterSecondRun.items).toHaveLength(1);
    expect(journey.alertsAfterSecondRun.items[0]?.id).toBe(journey.alerts.body.items[0]?.id);

                                                                              
    expect(journey.forged.status).toBe(400);
    expect(journey.forged.body.error.code).toBe('INVALID_SIGNATURE');
    expect(journey.forged.body.error.requestId).toBeTruthy();

    expect(journey.replay.status).toBe(200);
    expect(journey.replay.body.received).toBe(true);
    expect(journey.replay.body.duplicate).toBe(true);
    expect(journey.replay.body.outcome).toBe('duplicate');

                                                    
    expect(journey.subscriptionAfterReplay).toBe(journey.subscriptionBefore);
    expect(journey.reportAfterReplay.totalCostNano).toBe(journey.report.body.totalCostNano);
    expect(journey.reportAfterReplay.dimensions).toEqual(journey.report.body.dimensions);

                                                                                                 
    expect(journey.refused.status).toBe(400);
    expect(journey.refused.body.error.code).toBe('VALIDATION_ERROR');
    expect(journey.refused.body.error.requestId).toBeTruthy();

    expect(journey.secondRegistration.status).toBe(201);
    expect(journey.secondRegistration.body.tenant.id).not.toBe(journey.tenantId);
    expect(journey.secondReport.status).toBe(200);
    expect(journey.secondReport.body.dimensions.apiCall.used).toBe(0);
    expect(journey.secondReport.body.dimensions.aiToken.used).toBe(0);
    expect(journey.secondReport.body.totalCostNano).toBe(0);
    expect(journey.secondEventPage.status).toBe(200);
    expect(journey.secondEventPage.body.items).toHaveLength(0);

                                                          
    expect(journey.reportAfterSecond.totalCostNano).toBe(journey.report.body.totalCostNano);
    expect(journey.reportAfterSecond.dimensions).toEqual(journey.report.body.dimensions);

                                                                                 
    expect(journey.overQuotaReport.status).toBe(200);
    expect(journey.overQuotaReport.status).not.toBe(402);
    expect(journey.overQuotaReport.status).not.toBe(429);
    expect(journey.overQuotaReport.body.dimensions.apiCall.used).toBe(2000);
    expect(journey.overQuotaReport.body.dimensions.apiCall.limit).toBe(FREE_CALLS);
    expect(journey.overQuotaReport.body.dimensions.apiCall.remaining).toBe(FREE_CALLS - 2000);
    expect(journey.overQuotaReport.body.totalCostNano).toBe(4_000_000_000);

                                                                          
    expect(journey.login.status).toBe(200);
    expect(journey.login.body.accessToken).toBeTruthy();
    expect(journey.login.body.tenant.id).toBe(journey.tenantId);

                                                                                   
    expect(journey.duplicate.status).toBe(409);
    expect(journey.duplicate.body.error.code).toBe('USER_EXISTS');
    expect(journey.unauthenticated.status).toBe(401);
    expect(journey.unauthenticated.body.error.code).toBe('UNAUTHORIZED');
    expect(journey.member.status).toBe(403);
    expect(journey.member.body.error.code).toBe('FORBIDDEN');
    expect(journey.unknownPeriod.status).toBe(404);
    expect(journey.unknownPeriod.body.error.code).toBe('NOT_FOUND');

    expect(journey.passwordHash).not.toBe(PASSWORD);
    expect(journey.passwordHash.startsWith('$argon2')).toBe(true);
    expect(journey.storeText).not.toContain(PASSWORD);
    expect(journey.storeText).not.toContain(journey.token);
    expect(journey.storeText).not.toContain(journey.secondToken);
    expect(journey.storeText).not.toContain(WEBHOOK_SECRET);
    expect(journey.storeText).not.toContain(SIGNING_SECRET);
    expect(journey.storeText).not.toContain(PAYMENT_KEY);
    expect(journey.storeText).not.toContain(PROVIDER_KEY);

                                                         
    expect(journey.logLines.length).toBeGreaterThan(10);
    const logText = journey.logLines.join('\n');
    expect(logText).toContain('http.request');
    expect(logText).not.toContain(PASSWORD);
    expect(logText).not.toContain(journey.passwordHash);
    expect(logText).not.toContain(journey.token);
    expect(logText).not.toContain(journey.secondToken);
    expect(logText).not.toContain(WEBHOOK_SECRET);
    expect(logText).not.toContain(SIGNING_SECRET);
    expect(logText).not.toContain(PAYMENT_KEY);
    expect(logText).not.toContain(PROVIDER_KEY);
    expect(logText.toLowerCase()).not.toContain('authorization');
    expect(logText.toLowerCase()).not.toContain('bearer ');

                                                                                                 
                                                                                            
    const requestLines = parseLogLines(journey.logLines).filter(
      (line) => line['event'] === 'http.request',
    );
    expect(requestLines.length).toBeGreaterThan(10);
    for (const line of requestLines) {
      expect(typeof line['requestId']).toBe('string');
      expect(typeof line['route']).toBe('string');
      expect(typeof line['method']).toBe('string');
      expect(typeof line['status']).toBe('number');
    }

                                                                                                 
                                                                                            
                                                                                            
    expect(await storeCounts(application)).toEqual({
      tenants: 2,
      users: 2,
      subscriptions: 2,
      usage_events: 3,
      usage_rollups: 2,
      provider_events: 1,
      job_runs: 3,
      reconciliation_issues: 1,
      alerts: 1,
    });
  });

  it('E2E-RPT-05 repeats the journey against a fresh store with the same outcomes', async () => {
    const secondDatabase = startTestDatabase();
    const secondApplication = new DatabaseClient({
      url: secondDatabase.url,
      maxConnections: 8,
      statementTimeoutMs: 30_000,
    });
    let secondService: RunningService | undefined;

    try {
      await new MigrationRunner(secondApplication, readMigrations(MIGRATIONS)).apply();
      const port = await reserveFreePort();
      secondService = await startService({
        env: serviceEnv(secondDatabase.url, port),
        exit: jest.fn(),
      });

      expect(await storeCounts(secondApplication)).toEqual(emptyStore());
      const second = await playJourney(
        secondService.app.getHttpServer() as Server,
        secondApplication,
        payment,
      );

      expect(summarise(second)).toEqual(summarise(journey));
    } finally {
      await secondService?.app.close().catch(() => undefined);
      await secondApplication.close().catch(() => undefined);
      secondDatabase.stop();
    }
  }, 600_000);
});

   
                                                                       
  
                                                                                               
                                           
   
function summarise(journey: Journey): Record<string, unknown> {
  return {
    registration: {
      status: journey.registration.status,
      role: journey.registration.body.user.role,
      plan: journey.registration.body.subscription.planCode,
      subscription: journey.registration.body.subscription.status,
    },
    meter: {
      status: journey.meter.status,
      dimension: journey.meter.body.usageEvent.dimension,
      quantity: journey.meter.body.usageEvent.quantity,
      costNano: journey.meter.body.usageEvent.costNano,
      used: journey.meter.body.usage.apiCall.used,
      limit: journey.meter.body.usage.apiCall.limit,
      remaining: journey.meter.body.usage.apiCall.remaining,
    },
    meterRepeat: {
      status: journey.meterRepeat.status,
      sameEvent: journey.meterRepeat.body.usageEvent.id === journey.meter.body.usageEvent.id,
    },
    generation: {
      status: journey.generation.status,
      inputTokens: journey.generation.body.usage.inputTokens,
      cachedInputTokens: journey.generation.body.usage.cachedInputTokens,
      outputTokens: journey.generation.body.usage.outputTokens,
      reasoningTokens: journey.generation.body.usage.reasoningTokens ?? null,
      costNano: journey.generation.body.cost.costNano,
    },
    checkout: { status: journey.checkout.status, planCode: journey.checkout.body.planCode },
    completion: {
      status: journey.completion.status,
      outcome: journey.completion.body.outcome,
      duplicate: journey.completion.body.duplicate,
    },
    subscription: {
      planCode: journey.subscriptionAfterUpgrade.planCode,
      status: journey.subscriptionAfterUpgrade.status,
    },
    report: {
      plan: journey.report.body.plan.code,
      planName: journey.report.body.plan.name,
                                                                                            
                                                                                              
                                                                                            
                                                               
      apiCall: {
        used: journey.report.body.dimensions.apiCall.used,
        costNano: journey.report.body.dimensions.apiCall.costNano,
      },
      aiToken: {
        used: journey.report.body.dimensions.aiToken.used,
        costNano: journey.report.body.dimensions.aiToken.costNano,
      },
      totalCostNano: journey.report.body.totalCostNano,
      totalCostUsd: journey.report.body.totalCostUsd,
      budget: journey.report.body.aiCostBudget,
    },
    events: {
      count: journey.eventPage.body.items.length,
      dimensions: journey.eventPage.body.items.map((event) => event.dimension),
      keys: journey.eventPage.body.items.map((event) => event.idempotencyKey),
      hasMore: journey.eventPage.body.hasMore,
    },
    rollup: {
      jobName: journey.run.jobName,
      status: journey.run.status,
      rows: journey.rollupRows.map((row) => ({
        dimension: row.usage_dimension,
        quantity: row.quantity,
        cost: row.cost_nano,
      })),
    },
    drift: {
      issueType: journey.issues.body.items[0]?.issueType,
      issueStatus: journey.issues.body.items[0]?.status,
      expected: journey.issues.body.items[0]?.expectedState['status'],
      actual: journey.issues.body.items[0]?.actualState['status'],
      alertType: journey.alerts.body.items[0]?.type,
      severity: journey.alerts.body.items[0]?.severity,
      mirrorUnchanged: journey.subscriptionAfter === journey.subscriptionBefore,
    },
    secondRun: {
      status: journey.secondRun.status,
      issues: journey.issuesAfterSecondRun.items.length,
      alerts: journey.alertsAfterSecondRun.items.length,
    },
    forged: { status: journey.forged.status, code: journey.forged.body.error.code },
    replay: { status: journey.replay.status, duplicate: journey.replay.body.duplicate },
    refused: { status: journey.refused.status, code: journey.refused.body.error.code },
    secondCustomer: {
      status: journey.secondRegistration.status,
      used: journey.secondReport.body.dimensions.apiCall.used,
      totalCostNano: journey.secondReport.body.totalCostNano,
      events: journey.secondEventPage.body.items.length,
    },
    overQuota: {
      status: journey.overQuotaReport.status,
      used: journey.overQuotaReport.body.dimensions.apiCall.used,
      remaining: journey.overQuotaReport.body.dimensions.apiCall.remaining,
      totalCostNano: journey.overQuotaReport.body.totalCostNano,
    },
  };
}

function serviceEnv(databaseUrl: string, port: number): Record<string, string> {
  return {
    JWT_SECRET: SIGNING_SECRET,
    STRIPE_PROTOCOL: 'http',
    PAYMENT_PROVIDER: 'mock',
    STRIPE_HOST: 'localhost',
    STRIPE_PORT: '9100',
    STRIPE_SECRET_KEY: PAYMENT_KEY,
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    STRIPE_PLAN_PRICE_ID_PRO: PRICE_ID,
    PUBLIC_BASE_URL: 'http://localhost:3200',
    PORT: String(port),
    NODE_ENV: 'test',
    DATABASE_URL: databaseUrl,
    DATABASE_STATEMENT_TIMEOUT_MS: '15000',
    MIGRATIONS_DIR: MIGRATIONS,
    AI_MODE: 'live',
    OPENAI_BASE_URL: 'http://localhost:9101/v1',
    OPENAI_API_KEY: PROVIDER_KEY,
    OPENAI_MODEL: 'meterline-double-model',
  };
}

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
                              
  readonly trigger: { readonly status: number; readonly body: TriggerBody };
  readonly run: JobRunItem;
                                         
  readonly reportAfterRollup: ReportBody;
  readonly rollupRows: readonly RollupRow[];
                                                     
  readonly reconcileTrigger: { readonly status: number; readonly body: TriggerBody };
                                                    
  readonly reconcileRun: JobRunItem;
  readonly issues: {
    readonly status: number;
    readonly body: { readonly items: readonly IssueItem[] };
  };
  readonly alerts: {
    readonly status: number;
    readonly body: { readonly items: readonly AlertItem[] };
  };
                                                                     
  readonly subscriptionBefore: string;
  readonly subscriptionAfter: string;
                                             
  readonly secondTrigger: { readonly status: number; readonly body: TriggerBody };
                                                           
  readonly secondRun: JobRunItem;
                                                                  
  readonly issuesAfterSecondRun: { readonly items: readonly IssueItem[] };
                                                           
  readonly alertsAfterSecondRun: { readonly items: readonly AlertItem[] };
                                            
  readonly forged: { readonly status: number; readonly body: FailureBody };
  readonly replay: { readonly status: number; readonly body: EventBody };
                                                              
  readonly subscriptionAfterReplay: string;
  readonly reportAfterReplay: ReportBody;
                                                        
  readonly refused: { readonly status: number; readonly body: FailureBody };
                                            
  readonly secondRegistration: { readonly status: number; readonly body: SessionBody };
                                     
  readonly secondToken: string;
                                      
  readonly secondReport: { readonly status: number; readonly body: ReportBody };
                                      
  readonly secondEventPage: { readonly status: number; readonly body: EventPage };
                                                                       
  readonly reportAfterSecond: ReportBody;
                                                                                      
  readonly overQuotaReport: { readonly status: number; readonly body: ReportBody };
                                                            
  readonly email: string;
  readonly login: { readonly status: number; readonly body: SessionBody };
                                                                      
  readonly duplicate: { readonly status: number; readonly body: FailureBody };
                                                           
  readonly unauthenticated: { readonly status: number; readonly body: FailureBody };
                                                                             
  readonly member: { readonly status: number; readonly body: FailureBody };
                                                            
  readonly unknownPeriod: { readonly status: number; readonly body: FailureBody };
  readonly storeText: string;
                                                          
  readonly passwordHash: string;
                                                                       
  readonly logLines: readonly string[];
}

                                          
interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: Record<string, unknown>;
  };
}

interface IssueItem {
  readonly id: string;
  readonly tenantId: string;
  readonly issueType: string;
  readonly expectedState: Record<string, unknown>;
  readonly actualState: Record<string, unknown>;
  readonly status: string;
  readonly detectedAt: string;
}

interface AlertItem {
  readonly id: string;
  readonly tenantId?: string;
  readonly type: string;
  readonly severity: string;
  readonly message: string;
  readonly status: string;
  readonly createdAt: string;
}

interface TriggerBody {
  readonly runId: string;
  readonly jobName: string;
}

interface JobRunItem {
  readonly id: string;
  readonly jobName: string;
  readonly status: string;
  readonly attempt: number;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly errorCode: string | null;
}

interface RollupRow {
  readonly usage_dimension: string;
  readonly quantity: number;
  readonly cost_nano: number;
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

   
                                                  
  
                                                                                                 
                                                                                          
              
   
async function playJourney(
  server: Server,
  store: DatabaseClient,
  payment: PaymentDouble,
): Promise<Journey> {
  const capture = captureLogLines();
  try {
    const journey = await runJourney(server, store, payment);
    return { ...journey, logLines: capture.lines.slice() };
  } finally {
    capture.restore();
  }
}

                                                         
async function runJourney(
  server: Server,
  store: DatabaseClient,
  payment: PaymentDouble,
): Promise<Omit<Journey, 'logLines'>> {
  const suffix = Math.random().toString(36).slice(2, 8);
  const customer = `cus_capstone_${suffix}`;
  const subscription = `sub_capstone_${suffix}`;
  const email = `capstone-${suffix}-${Date.now()}@example.com`;

  const registration = await request(server).post('/v1/auth/register').send({
    email,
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
    id: `cs_capstone_${suffix}`,
    url: `https://checkout.meterline.local/session/cs_capstone_${suffix}`,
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

  const completionBody = completionEvent(
    session.tenant.id,
    `evt_capstone_${suffix}`,
    customer,
    subscription,
    beforeUpgrade.currentPeriodStart,
    beforeUpgrade.currentPeriodEnd,
  );
  const completion = await deliver(server, completionBody);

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

  const trigger = await request(server)
    .post('/v1/jobs/usage-rollup/run')
    .set('Authorization', `Bearer ${token}`);
  const triggered = trigger.body as TriggerBody;
  const finishedRun = await waitForRun(server, token, triggered.runId);

  const reportAfterRollup = (
    await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`)
  ).body as ReportBody;
  const rollups = await store.query(
    'SELECT usage_dimension, quantity, cost_nano FROM usage_rollups WHERE tenant_id = $1 ORDER BY usage_dimension',
    [session.tenant.id],
  );

                                                                                               
                                                                                                
  const subscriptionBefore = await subscriptionRow(store, session.tenant.id);
  payment.answerSubscriptionsWith([
    {
      id: subscription,
      customer,
      status: 'past_due',
      current_period_start: Math.floor(
        Date.parse(subscriptionAfterUpgrade.currentPeriodStart) / 1000,
      ),
      current_period_end: Math.floor(Date.parse(subscriptionAfterUpgrade.currentPeriodEnd) / 1000),
      canceled_at: null,
      metadata: { plan_code: 'pro' },
    },
  ]);

  const reconcileTrigger = await request(server)
    .post('/v1/jobs/subscription-reconciliation/run')
    .set('Authorization', `Bearer ${token}`);
  const reconcileStarted = reconcileTrigger.body as TriggerBody;
  const reconcileRun = await waitForRun(server, token, reconcileStarted.runId);

  const issues = await request(server)
    .get('/v1/reconciliation')
    .set('Authorization', `Bearer ${token}`);
  const alerts = await request(server).get('/v1/alerts').set('Authorization', `Bearer ${token}`);
  const subscriptionAfter = await subscriptionRow(store, session.tenant.id);

                                                                                                 
  const secondTrigger = await request(server)
    .post('/v1/jobs/subscription-reconciliation/run')
    .set('Authorization', `Bearer ${token}`);
  const secondStarted = secondTrigger.body as TriggerBody;
  const secondRun = await waitForRun(server, token, secondStarted.runId);

  const issuesAfterSecondRun = await request(server)
    .get('/v1/reconciliation')
    .set('Authorization', `Bearer ${token}`);
  const alertsAfterSecondRun = await request(server)
    .get('/v1/alerts')
    .set('Authorization', `Bearer ${token}`);

                                                                                                
                                                              
  const forged = await deliver(server, completionBody, aWrongDigest());
  const replay = await deliver(server, completionBody);
  const subscriptionAfterReplay = await subscriptionRow(store, session.tenant.id);
  const reportAfterReplay = (
    await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`)
  ).body as ReportBody;

                                                  
  const refused = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'capstone-refused')
    .send({ surprise: true });

  const secondRegistration = await request(server)
    .post('/v1/auth/register')
    .send({
      email: `capstone-second-${suffix}-${Date.now()}@example.com`,
      password: PASSWORD,
      tenantName: 'Second Co',
    });
  const secondSession = secondRegistration.body as SessionBody;
  const secondToken = secondSession.accessToken;
  const secondReport = await request(server)
    .get('/v1/usage')
    .set('Authorization', `Bearer ${secondToken}`);
  const secondEventPage = await request(server)
    .get('/v1/usage/events')
    .set('Authorization', `Bearer ${secondToken}`);
  const reportAfterSecond = (
    await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`)
  ).body as ReportBody;

                                                                                                 
                                                                                                 
                                 
  await store.query(
    `INSERT INTO usage_events (
       tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
       quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
       provider, pricing_version, created_at
     )
     SELECT $1, 'capstone-over-quota', 'capstone-over-quota', 'api_call', 'api_call', 2000,
            4000000000, s.current_period_start, s.current_period_end, null, '"{}"'::jsonb,
            'internal', 'v1', now()
       FROM subscriptions s
      WHERE s.tenant_id = $1`,
    [secondSession.tenant.id],
  );
  const overQuotaReport = await request(server)
    .get('/v1/usage')
    .set('Authorization', `Bearer ${secondToken}`);

                                                                                              
  const login = await request(server).post('/v1/auth/login').send({ email, password: PASSWORD });
  const duplicate = await request(server)
    .post('/v1/auth/register')
    .send({ email, password: PASSWORD, tenantName: 'Capstone Co' });
  const unauthenticated = await request(server)
    .get('/v1/usage')
    .set('Authorization', 'Bearer not-a-token');
  const member = await request(server)
    .get('/v1/jobs')
    .set('Authorization', `Bearer ${memberToken(session.user.id, session.tenant.id)}`);
  const unknownPeriod = await request(server)
    .get('/v1/usage?period=2020-01-01T00:00:00.000Z')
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
    trigger: { status: trigger.status, body: triggered },
    run: finishedRun,
    reportAfterRollup,
    rollupRows: rollups.rows as unknown as RollupRow[],
    reconcileTrigger: { status: reconcileTrigger.status, body: reconcileStarted },
    reconcileRun,
    issues: {
      status: issues.status,
      body: issues.body as { readonly items: readonly IssueItem[] },
    },
    alerts: {
      status: alerts.status,
      body: alerts.body as { readonly items: readonly AlertItem[] },
    },
    subscriptionBefore,
    subscriptionAfter,
    secondTrigger: { status: secondTrigger.status, body: secondStarted },
    secondRun,
    issuesAfterSecondRun: {
      items: (issuesAfterSecondRun.body as { readonly items: readonly IssueItem[] }).items,
    },
    alertsAfterSecondRun: {
      items: (alertsAfterSecondRun.body as { readonly items: readonly AlertItem[] }).items,
    },
    forged: { status: forged.status, body: forged.body as FailureBody },
    replay: { status: replay.status, body: replay.body as EventBody },
    subscriptionAfterReplay,
    reportAfterReplay,
    refused: { status: refused.status, body: refused.body as FailureBody },
    secondRegistration: { status: secondRegistration.status, body: secondSession },
    secondToken,
    secondReport: { status: secondReport.status, body: secondReport.body as ReportBody },
    secondEventPage: {
      status: secondEventPage.status,
      body: secondEventPage.body as EventPage,
    },
    reportAfterSecond,
    overQuotaReport: {
      status: overQuotaReport.status,
      body: overQuotaReport.body as ReportBody,
    },
    email,
    login: { status: login.status, body: login.body as SessionBody },
    duplicate: { status: duplicate.status, body: duplicate.body as FailureBody },
    unauthenticated: {
      status: unauthenticated.status,
      body: unauthenticated.body as FailureBody,
    },
    member: { status: member.status, body: member.body as FailureBody },
    unknownPeriod: { status: unknownPeriod.status, body: unknownPeriod.body as FailureBody },
    storeText: await storeTextOf(store),
    passwordHash: await passwordHashOf(store, session.tenant.id),
  };
}

async function storeTextOf(store: DatabaseClient): Promise<string> {
  const parts: string[] = [];
  for (const table of JOURNEY_TABLES) {
    const answer = await store.query(`SELECT * FROM ${table}`);
    parts.push(JSON.stringify(answer.rows));
  }
  return parts.join('\n');
}

                                                       
async function passwordHashOf(store: DatabaseClient, tenantId: string): Promise<string> {
  const answer = await store.query('SELECT password_hash FROM users WHERE tenant_id = $1', [
    tenantId,
  ]);
  const hash = answer.rows[0]?.['password_hash'];
  return typeof hash === 'string' ? hash : '';
}

   
                                      
  
                                                                                                    
                                                 
   
function memberToken(userId: string, tenantId: string): string {
  const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, { now: () => new Date() }).issue(
    userId,
    tenantId,
    'member',
  );
  return issued.token;
}

async function subscriptionRow(store: DatabaseClient, tenantId: string): Promise<string> {
  const answer = await store.query(
    `SELECT id, tenant_id, plan_code, status, provider_customer_id, provider_subscription_id,
            current_period_start, current_period_end, cancel_at_period_end
       FROM subscriptions WHERE tenant_id = $1`,
    [tenantId],
  );
  return JSON.stringify(answer.rows[0] ?? null);
}

   
                                                          
  
                                                                                               
                                                  
   
async function waitForRun(server: Server, token: string, runId: string): Promise<JobRunItem> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const listing = await request(server).get('/v1/jobs').set('Authorization', `Bearer ${token}`);
    const runs = (listing.body as { readonly items: readonly JobRunItem[] }).items;
    const run = runs.find((item) => item.id === runId);
    if (run !== undefined && run.finishedAt !== null) {
      return run;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`the run ${runId} did not finish.`);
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
