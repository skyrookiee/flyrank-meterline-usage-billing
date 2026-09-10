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
import { permitDestination } from '../helpers/network-guard';
import { captureLogLines, parseLogLines, waitForEventLines } from '../helpers/log-capture';
import type { LogCapture } from '../helpers/log-capture';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                          
  
                                                                                              
                                                                                               
                                                                                             
                                                                                                 
                                             
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const OTHER_SECRET = 'meterline-test-signing-secret-value-9999';
const LIFETIME = 86_400;
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';

                                               
const FREE_ALLOWANCE = 1000;
                                              
const PRO_ALLOWANCE = 50_000;
                                                          
const FREE_CALL_COST = 2_000_000;
                                                         
const PRO_CALL_COST = 1_000_000;
const FREE_CALL_USD = '0.002000';
const PRO_CALL_USD = '0.001000';

interface SessionBody {
  readonly accessToken: string;
  readonly user: { readonly id: string; readonly email: string };
  readonly tenant: { readonly id: string; readonly slug: string };
  readonly subscription: {
    readonly planCode: string;
    readonly status: string;
    readonly currentPeriodStart: string;
    readonly currentPeriodEnd: string;
  };
}

interface MeterBody {
  readonly usageEvent: {
    readonly id: string;
    readonly dimension: string;
    readonly quantity: number;
    readonly costNano: number;
    readonly costUsd: string;
    readonly periodStart: string;
    readonly periodEnd: string;
    readonly idempotencyKey: string;
    readonly createdAt: string;
  };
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

interface ListingItem {
  readonly id: string;
  readonly costNano: number;
  readonly costUsd: string;
  readonly createdAt: string;
}

interface ListingBody {
  readonly items: readonly ListingItem[];
  readonly nextCursor?: string;
  readonly hasMore: boolean;
}

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: Record<string, unknown>;
  };
}

                                                                                       
interface Journey {
  readonly session: SessionBody;
  readonly firstText: string;
  readonly first: MeterBody;
  readonly boundary: MeterBody;
  readonly refusalStatus: number;
  readonly refusal: FailureBody;
  readonly refusalHeaderId: string;
  readonly exhaustedStatus: number;
  readonly exhausted: FailureBody;
  readonly retryAfter: string | undefined;
  readonly retryAfterBounds: readonly [number, number];
  readonly inactiveStatus: number;
  readonly inactive: FailureBody;
  readonly storedEvents: number;
  readonly storedCost: number;
  readonly reportedCost: number;
  readonly listing: readonly ListingItem[];
  readonly unauthorised: readonly FailureBody[];
  readonly concurrentAdmitted: number;
  readonly concurrentRefused: number;
  readonly concurrentEvents: number;
  readonly concurrentUsage: number;
  readonly logLines: readonly string[];
}

describe('the quota boundary journey', () => {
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
                                                                                           
                                                                                               
    permitDestination('localhost', 9100);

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
        DATABASE_STATEMENT_TIMEOUT_MS: '30000',
        MIGRATIONS_DIR: MIGRATIONS,
                                                                                      
                                                        
        RATE_LIMIT_PER_MINUTE: '100000',
        RATE_LIMIT_BURST: '100000',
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

  it('E2E-JRN-06 drives the tenant to the allowance and refuses the request after it', async () => {
    const capture = captureLogLines();
    try {
      journey = await playJourney(server, application, capture);
      await waitForEventLines(capture, 'http.request', 1);
    } finally {
      capture.restore();
    }

    const session = journey.session;

    console.log('the customer', session.tenant.slug, session.subscription.planCode);
    console.log('the first answer', journey.firstText);
    console.log('the boundary answer', JSON.stringify(journey.boundary.usage));
    console.log('the refusal', JSON.stringify(journey.refusal));

    expect(session.subscription.planCode).toBe('free');
    expect(session.subscription.status).toBe('active');

    expect(journey.first.usageEvent.dimension).toBe('api_call');
    expect(journey.first.usageEvent.quantity).toBe(1);
    expect(journey.first.usageEvent.costNano).toBe(FREE_CALL_COST);
    expect(journey.first.usageEvent.costUsd).toBe(FREE_CALL_USD);
    expect(journey.first.usageEvent.periodStart).toBe(session.subscription.currentPeriodStart);
    expect(journey.first.usageEvent.periodEnd).toBe(session.subscription.currentPeriodEnd);

    expect(journey.boundary.usage.apiCall.used).toBe(FREE_ALLOWANCE);
    expect(journey.boundary.usage.apiCall.limit).toBe(FREE_ALLOWANCE);
    expect(journey.boundary.usage.apiCall.remaining).toBe(0);

    expect(journey.refusalStatus).toBe(402);
    expect(journey.refusal.error.code).toBe('PLAN_LIMIT_EXCEEDED');
    expect(journey.refusal.error.details).toMatchObject({
      dimension: 'api_call',
      used: FREE_ALLOWANCE,
      limit: FREE_ALLOWANCE,
      remaining: 0,
      reserved: 1,
      plan: 'free',
      upgradeAvailable: true,
      requiredPlan: 'pro',
      periodStart: session.subscription.currentPeriodStart,
      periodEnd: session.subscription.currentPeriodEnd,
      resetAt: session.subscription.currentPeriodEnd,
    });

                                                                            
    expect(journey.storedEvents).toBe(FREE_ALLOWANCE + 1);
  }, 900_000);

  it('E2E-JRN-07 produces every refusal cause from a real store state', () => {
    console.log('the exhaustion', JSON.stringify(journey.exhausted));
    console.log('the entitlement refusal', JSON.stringify(journey.inactive));

    expect(journey.exhaustedStatus).toBe(429);
    expect(journey.exhausted.error.code).toBe('QUOTA_EXHAUSTED');
    expect(journey.exhausted.error.details).toMatchObject({
      dimension: 'api_call',
      used: PRO_ALLOWANCE,
      limit: PRO_ALLOWANCE,
      remaining: 0,
      reserved: 1,
      plan: 'pro',
      upgradeAvailable: false,
    });
    expect(journey.exhausted.error.details?.['requiredPlan']).toBeUndefined();

                                                              
    const retryAfter = Number(journey.retryAfter);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeGreaterThanOrEqual(journey.retryAfterBounds[0]);
    expect(retryAfter).toBeLessThanOrEqual(journey.retryAfterBounds[1]);

    expect(journey.inactiveStatus).toBe(402);
    expect(journey.inactive.error.code).toBe('PLAN_INACTIVE');
    expect(journey.inactive.error.details).toMatchObject({
      status: 'past_due',
      plan: 'free',
    });
    expect(journey.inactive.error.details?.['dimension']).toBeUndefined();
  });

  it('E2E-JRN-08 reconciles the money against the store and by hand', () => {
    const byHand = FREE_ALLOWANCE * FREE_CALL_COST + PRO_CALL_COST;

    console.log('the reported cost', journey.reportedCost, 'the stored cost', journey.storedCost);

    expect(journey.storedCost).toBe(journey.reportedCost);
    expect(journey.reportedCost).toBe(byHand);

                                                              
    const rendered = new Map<number, string>();
    for (const item of journey.listing) {
      rendered.set(item.costNano, item.costUsd);
    }
    expect([...rendered.entries()].sort()).toEqual([
      [PRO_CALL_COST, PRO_CALL_USD],
      [FREE_CALL_COST, FREE_CALL_USD],
    ]);
  });

  it('E2E-JRN-09 gives the last unit to one of two simultaneous requests', () => {
    console.log(
      'the concurrent pair',
      journey.concurrentAdmitted,
      journey.concurrentRefused,
      journey.concurrentEvents,
      journey.concurrentUsage,
    );

    expect(journey.concurrentAdmitted).toBe(1);
    expect(journey.concurrentRefused).toBe(1);
    expect(journey.concurrentEvents).toBe(1);
    expect(journey.concurrentUsage).toBe(FREE_ALLOWANCE);
  });

  it('refuses the four bad credentials alike on both protected routes', () => {
    const codes = new Set(journey.unauthorised.map((answer) => answer.error.code));
    const messages = new Set(journey.unauthorised.map((answer) => answer.error.message));

    expect(journey.unauthorised).toHaveLength(8);
    expect(codes).toEqual(new Set(['UNAUTHORIZED']));
    expect(messages.size).toBe(1);
    for (const answer of journey.unauthorised) {
      expect(answer.error.details).toBeUndefined();
    }
    expect(new Set(journey.unauthorised.map((answer) => answer.error.requestId)).size).toBe(8);
  });

  it('lists the journey back and discloses nothing', () => {
    expect(journey.listing).toHaveLength(journey.storedEvents);

    const stamps = journey.listing.map((item) => item.createdAt);
    expect(stamps).toEqual([...stamps].sort().reverse());

    const keys = journey.listing.map((item) => item.id);
    expect(new Set(keys).size).toBe(journey.storedEvents);

    const text = journey.logLines.join('\n');
    expect(text).not.toContain('Authorization');
    expect(text).not.toContain('Bearer');
    expect(text).not.toContain(journey.session.accessToken);

    for (const line of jsonLines(journey.logLines)) {
      expect(line['event']).toEqual(expect.any(String));
    }

                                                                                                
                                                                                            
                                                 
    for (const line of jsonLines(journey.logLines).filter(
      (entry) => entry['event'] === 'http.request',
    )) {
      expect(line['requestId']).toEqual(expect.any(String));
      expect(line['route']).toEqual(expect.any(String));
      expect(line['method']).toEqual(expect.any(String));
      expect(line['status']).toEqual(expect.any(Number));
    }

    const refusalLine = jsonLines(journey.logLines).find(
      (line) => line['requestId'] === journey.refusal.error.requestId,
    );
    expect(journey.refusal.error.requestId).toBe(journey.refusalHeaderId);
    expect(refusalLine?.['route']).toBe('/v1/meter');
    expect(refusalLine?.['method']).toBe('POST');
    expect(refusalLine?.['status']).toBe(402);
  });

  it('plays the journey again against a freshly prepared store', async () => {
    const second = startTestDatabase();
    const client = new DatabaseClient({
      url: second.url,
      maxConnections: 8,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(client, readMigrations(MIGRATIONS)).apply();

    const port = await reserveFreePort();
    const other = await startService({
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
        DATABASE_URL: second.url,
        DATABASE_STATEMENT_TIMEOUT_MS: '30000',
        MIGRATIONS_DIR: MIGRATIONS,
                                                                                      
                                                        
        RATE_LIMIT_PER_MINUTE: '100000',
        RATE_LIMIT_BURST: '100000',
      },
      exit: jest.fn(),
    });

    try {
      const capture = captureLogLines();
      let repeated: Journey;
      try {
        repeated = await playJourney(other.app.getHttpServer() as Server, client, capture);
      } finally {
        capture.restore();
      }

      console.log('the second run', repeated.storedEvents, repeated.reportedCost);

      expect(repeated.storedEvents).toBe(journey.storedEvents);
      expect(repeated.reportedCost).toBe(journey.reportedCost);
      expect(repeated.storedCost).toBe(journey.storedCost);
      expect(repeated.refusalStatus).toBe(journey.refusalStatus);
      expect(repeated.refusal.error.code).toBe(journey.refusal.error.code);
                                                                                    
      expect(withoutPeriod(repeated.refusal.error.details)).toEqual(
        withoutPeriod(journey.refusal.error.details),
      );
      expect(repeated.refusal.error.details?.['resetAt']).toBe(
        repeated.refusal.error.details?.['periodEnd'],
      );
      expect(repeated.exhaustedStatus).toBe(journey.exhaustedStatus);
      expect(repeated.exhausted.error.code).toBe(journey.exhausted.error.code);
      expect(repeated.inactiveStatus).toBe(journey.inactiveStatus);
      expect(repeated.inactive.error.code).toBe(journey.inactive.error.code);
      expect(repeated.concurrentAdmitted).toBe(journey.concurrentAdmitted);
      expect(repeated.concurrentRefused).toBe(journey.concurrentRefused);
      expect(repeated.concurrentUsage).toBe(journey.concurrentUsage);
    } finally {
      await other.app.close().catch(() => undefined);
      await client.close().catch(() => undefined);
      second.stop();
    }
  }, 900_000);
});

   
                                                  
  
                                                                                              
                                                                                             
                                                                        
   
async function playJourney(
  server: Server,
  application: DatabaseClient,
  capture: Pick<LogCapture, 'lines'>,
): Promise<Journey> {
  const registered = await request(server)
    .post('/v1/auth/register')
    .send({
      email: `journey-${Date.now()}@example.com`,
      password: PASSWORD,
      tenantName: 'Journey Co',
    });
  expect(registered.status).toBe(201);
  const session = registered.body as SessionBody;
  const token = session.accessToken;

                                                                                          
  const unauthorised = await refuseBadCredentials(server, session);

                                                                       
  const first = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-1')
    .send({});
  expect(first.status).toBe(201);
  const firstBody = first.body as MeterBody;
  const firstText = first.text;

  const repeated = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-1')
    .send({});
  expect(repeated.status).toBe(201);
  expect(repeated.text).toBe(firstText);
  expect(await eventsOf(application, session.tenant.id)).toHaveLength(1);

                                                                              
  const conflict = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-1')
    .send({ metadata: { different: true } });
  expect(conflict.status).toBe(409);
  expect((conflict.body as FailureBody).error.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
  expect(await eventsOf(application, session.tenant.id)).toHaveLength(1);

  let made = 1;
  let used = firstBody.usage.apiCall.used;
  while (used < FREE_ALLOWANCE - 1) {
    made += 1;
    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', `journey-${made}`)
      .send({});
    expect(metered.status).toBe(201);
    const body = metered.body as MeterBody;
    used = body.usage.apiCall.used;
    expect(used).toBe(made);
  }
  expect(used).toBe(FREE_ALLOWANCE - 1);

                                                     
  made += 1;
  const boundary = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', `journey-${made}`)
    .send({});
  expect(boundary.status).toBe(201);
  const boundaryBody = boundary.body as MeterBody;
  expect(boundaryBody.usage.apiCall.used).toBe(FREE_ALLOWANCE);
  expect(boundaryBody.usage.apiCall.remaining).toBe(0);

                                            
  const refused = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-refused')
    .send({});
  const refusal = refused.body as FailureBody;
  expect(refused.status).toBe(402);
  expect(refusal.error.code).toBe('PLAN_LIMIT_EXCEEDED');
  expect(await eventsOf(application, session.tenant.id)).toHaveLength(FREE_ALLOWANCE);
  expect(refused.headers['retry-after']).toBeUndefined();

  await setPlan(application, session.tenant.id, 'pro');
  const restored = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-refused')
    .send({});
  expect(restored.status).toBe(201);
  const restoredBody = restored.body as MeterBody;
  expect(restoredBody.usageEvent.costNano).toBe(PRO_CALL_COST);
  expect(restoredBody.usageEvent.costUsd).toBe(PRO_CALL_USD);

                                                                           
  const exhaustedTenant = await createTenant(application, 'Exhausted Co');
  await setPlan(application, exhaustedTenant.id, 'pro');
  await seedCalls(application, exhaustedTenant.id, PRO_ALLOWANCE, PRO_CALL_COST, 'exhausted');
  const askedAt = Date.now();
  const exhausted = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${tokenFor(exhaustedTenant.id)}`)
    .set('Idempotency-Key', 'journey-exhausted')
    .send({});
  const answeredAt = Date.now();
  const exhaustedBody = exhausted.body as FailureBody;
  expect(exhausted.status).toBe(429);
  expect(exhaustedBody.error.code).toBe('QUOTA_EXHAUSTED');
  const resetAt = new Date(exhaustedTenant.periodEnd).getTime();
  const retryAfterBounds: readonly [number, number] = [
    Math.ceil((resetAt - answeredAt) / 1000),
    Math.ceil((resetAt - askedAt) / 1000),
  ];

                                                                
  await setPlan(application, session.tenant.id, 'free');
  await setStatus(application, session.tenant.id, 'past_due');
  const inactive = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', 'journey-inactive')
    .send({});
  const inactiveBody = inactive.body as FailureBody;
  expect(inactive.status).toBe(402);
  expect(inactiveBody.error.code).toBe('PLAN_INACTIVE');
  await setStatus(application, session.tenant.id, 'active');

  const stored = await eventsOf(application, session.tenant.id);
  const storedCost = stored.reduce((sum, row) => sum + Number(row['cost_nano']), 0);

  const listing: ListingItem[] = [];
  let cursor: string | undefined;
  do {
    const query =
      cursor === undefined ? 'limit=100' : `limit=100&cursor=${encodeURIComponent(cursor)}`;
    const page = await request(server)
      .get(`/v1/usage/events?${query}`)
      .set('Authorization', `Bearer ${token}`);
    expect(page.status).toBe(200);
    const body = page.body as ListingBody;
    listing.push(...body.items);
    cursor = body.nextCursor;
  } while (cursor !== undefined);

  const neighbour = await createTenant(application, 'Neighbour Co');
  await setPlan(application, neighbour.id, 'free');
  const neighbourToken = tokenFor(neighbour.id);
  let neighbourMade = 0;
  let neighbourUsed = 0;
  while (neighbourUsed < FREE_ALLOWANCE - 1) {
    neighbourMade += 1;
    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${neighbourToken}`)
      .set('Idempotency-Key', `neighbour-${neighbourMade}`)
      .send({});
    expect(metered.status).toBe(201);
    neighbourUsed = (metered.body as MeterBody).usage.apiCall.used;
    expect(neighbourUsed).toBe(neighbourMade);
  }

  const pair = await Promise.all([
    request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${neighbourToken}`)
      .set('Idempotency-Key', 'neighbour-last-a')
      .send({}),
    request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${neighbourToken}`)
      .set('Idempotency-Key', 'neighbour-last-b')
      .send({}),
  ]);
  const admitted = pair.filter((response) => response.status === 201).length;
  const refusedPair = pair.filter((response) => response.status === 402).length;
  const neighbourEvents = await eventsOf(application, neighbour.id);

  expect(admitted).toBe(1);
  expect(refusedPair).toBe(1);
  expect(neighbourEvents).toHaveLength(FREE_ALLOWANCE);

  return {
    session,
    firstText,
    first: firstBody,
    boundary: boundaryBody,
    refusalStatus: refused.status,
    refusal,
    refusalHeaderId: String(refused.headers['x-request-id']),
    exhaustedStatus: exhausted.status,
    exhausted: exhaustedBody,
    retryAfter: exhausted.headers['retry-after'],
    retryAfterBounds,
    inactiveStatus: inactive.status,
    inactive: inactiveBody,
    storedEvents: stored.length,
    storedCost,
    reportedCost: restoredBody.usage.apiCall.costNano,
    listing,
    unauthorised,
    concurrentAdmitted: admitted,
    concurrentRefused: refusedPair,
    concurrentEvents: neighbourEvents.length - (FREE_ALLOWANCE - 1),
    concurrentUsage: neighbourEvents.length,
    logLines: capture.lines,
  };
}

async function refuseBadCredentials(
  server: Server,
  session: SessionBody,
): Promise<readonly FailureBody[]> {
  const forged = new AccessTokenService(OTHER_SECRET, LIFETIME, { now: () => new Date() }).issue(
    session.user.id,
    session.tenant.id,
    'owner',
  );
  const expired = new AccessTokenService(SIGNING_SECRET, 1, {
    now: () => new Date(Date.now() - 10_000),
  }).issue(session.user.id, session.tenant.id, 'owner');

  const attempts: readonly { readonly headers: Record<string, string> }[] = [
    { headers: {} },
    { headers: { Authorization: 'Bearer' } },
    { headers: { Authorization: `Bearer ${forged.token}` } },
    { headers: { Authorization: `Bearer ${expired.token}` } },
  ];

  const answers: FailureBody[] = [];
  for (const attempt of attempts) {
    const calls = [
      request(server).post('/v1/meter').set('Idempotency-Key', 'journey-unauthorised'),
      request(server).get('/v1/usage/events'),
    ];
    for (const call of calls) {
      const response = await call.set(attempt.headers);
      expect(response.status).toBe(401);
      answers.push(response.body as FailureBody);
    }
  }
  return answers;
}

                                                             
async function eventsOf(
  application: DatabaseClient,
  tenantId: string,
): Promise<readonly Record<string, unknown>[]> {
  const answer = await application.query(
    'SELECT id, cost_nano FROM usage_events WHERE tenant_id = $1 ORDER BY created_at, id',
    [tenantId],
  );
  return answer.rows;
}

                                                                              
async function createTenant(
  application: DatabaseClient,
  name: string,
): Promise<{ readonly id: string; readonly periodEnd: Date }> {
  const tenant = await application.query(
    "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
    [name, `journey-${name.toLowerCase().replaceAll(' ', '-')}-${Date.now()}`],
  );
  const id = String(tenant.rows[0]?.['id']);
                                                                                           
                                                                                       
  const startedAt = new Date();
  const endsAt = new Date(startedAt.getTime() + 30 * 24 * 60 * 60 * 1000);
  await application.query(
    `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
     VALUES ($1, 'free', 'active', $2, $3)`,
    [id, startedAt, endsAt],
  );
  return { id, periodEnd: endsAt };
}

                                                                        
function tokenFor(tenantId: string): string {
  const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, { now: () => new Date() }).issue(
    '11111111-1111-4111-8111-111111111111',
    tenantId,
    'owner',
  );
  return issued.token;
}

                                              
async function setPlan(application: DatabaseClient, tenantId: string, plan: string): Promise<void> {
  await application.query('UPDATE subscriptions SET plan_code = $2 WHERE tenant_id = $1', [
    tenantId,
    plan,
  ]);
}

                                                
async function setStatus(
  application: DatabaseClient,
  tenantId: string,
  status: string,
): Promise<void> {
  await application.query('UPDATE subscriptions SET status = $2 WHERE tenant_id = $1', [
    tenantId,
    status,
  ]);
}

   
                                                
  
                                                                                              
                                                                                           
                                                                                               
                                                                                           
                                                                    
   
async function seedCalls(
  application: DatabaseClient,
  tenantId: string,
  count: number,
  costNano: number,
  prefix: string,
): Promise<void> {
  await application.query(
    `INSERT INTO usage_events (
       tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
       quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
       provider, pricing_version, created_at
     )
     SELECT $1, $3 || '-' || series, $3 || '-fingerprint-' || series, 'api_call', 'api_call', 1,
            $4, s.current_period_start, s.current_period_end, null, '"{}"'::jsonb, 'internal', 'v1',
            now() - (series || ' seconds')::interval
     FROM generate_series(1, $2::int) AS series
     CROSS JOIN subscriptions s
     WHERE s.tenant_id = $1`,
    [tenantId, count, prefix, costNano],
  );
}

                                                                                    
function jsonLines(lines: readonly string[]): Record<string, unknown>[] {
  return parseLogLines(lines.filter((line) => line.trimStart().startsWith('{')));
}

                                                                               
function withoutPeriod(details: Record<string, unknown> | undefined): Record<string, unknown> {
  const rest = { ...(details ?? {}) };
  delete rest['periodStart'];
  delete rest['periodEnd'];
  delete rest['resetAt'];
  return rest;
}
