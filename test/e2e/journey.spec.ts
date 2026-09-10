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
import { captureLogLines } from '../helpers/log-capture';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                           
  
                                                                                           
                                                                                             
                                                                                          
                                                                    
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const OTHER_SECRET = 'meterline-test-signing-secret-value-9999';
const LIFETIME = 86_400;
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';
const ADDRESS = 'journey@example.com';
const TENANT_NAME = 'Ada Analytics';

interface SessionBody {
  readonly accessToken: string;
  readonly expiresIn: number;
  readonly user: { readonly id: string; readonly email: string; readonly role: string };
  readonly tenant: { readonly id: string; readonly name: string; readonly slug: string };
  readonly subscription: {
    readonly planCode: string;
    readonly status: string;
    readonly currentPeriodStart: string;
    readonly currentPeriodEnd: string;
    readonly cancelAtPeriodEnd: boolean;
  };
}

interface PrincipalBody {
  readonly user: { readonly id: string; readonly email: string; readonly role: string };
  readonly tenant: {
    readonly id: string;
    readonly name: string;
    readonly slug: string;
    readonly status: string;
  };
  readonly subscription: {
    readonly planCode: string;
    readonly status: string;
    readonly currentPeriodStart: string;
    readonly currentPeriodEnd: string;
    readonly cancelAtPeriodEnd: boolean;
  };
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

interface JourneyStep {
  readonly name: string;
  readonly status: number;
  readonly body: unknown;
}

interface Journey {
  readonly steps: readonly JourneyStep[];
  readonly logLines: readonly string[];
  readonly missingPlan: FailureBody;
  readonly registration: SessionBody;
  readonly principalWithRegistrationToken: PrincipalBody;
  readonly login: SessionBody;
  readonly principalWithLoginToken: PrincipalBody;
  readonly badTokens: readonly FailureBody[];
  readonly duplicate: FailureBody;
  readonly validationFailure: FailureBody;
  readonly retry: SessionBody;
  readonly second: SessionBody;
  readonly crossTenant: FailureBody;
  readonly hash: string;
}

class TestClock {
  constructor(private instant: Date) {}

  now(): Date {
    return this.instant;
  }
}

   
                                                      
  
                                                                                       
                                                                                               
                                                                                            
   
async function nextSecond(): Promise<void> {
  const second = Math.floor(Date.now() / 1000);
  while (Math.floor(Date.now() / 1000) === second) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

   
                                                                                         
  
                                                                                              
                       
   
async function playJourney(server: Server, application: DatabaseClient): Promise<Journey> {
  const steps: JourneyStep[] = [];
  const capture = captureLogLines();

  const record = async (
    name: string,
    call: () => request.Test,
  ): Promise<{ status: number; body: unknown }> => {
    const response = await call();
    steps.push({ name, status: response.status, body: response.body });
    return { status: response.status, body: response.body };
  };

  try {
                                                                                        
                                                     
    await application.query("UPDATE plans SET code = 'free-withdrawn' WHERE code = 'free'");
    const withoutPlan = await record('the registration without the base plan', () =>
      request(server)
        .post('/v1/auth/register')
        .send({ email: ADDRESS, password: PASSWORD, tenantName: TENANT_NAME }),
    );
    await application.query("UPDATE plans SET code = 'free' WHERE code = 'free-withdrawn'");

    const registered = await record('the registration', () =>
      request(server)
        .post('/v1/auth/register')
        .send({ email: ADDRESS, password: PASSWORD, tenantName: TENANT_NAME }),
    );
    const registration = registered.body as SessionBody;

    const firstRead = await record('the protected read with the registration token', () =>
      request(server).get('/v1/auth/me').set('Authorization', `Bearer ${registration.accessToken}`),
    );
    const principalWithRegistrationToken = firstRead.body as PrincipalBody;

    await nextSecond();
    const loggedIn = await record('the login', () =>
      request(server).post('/v1/auth/login').send({ email: ADDRESS, password: PASSWORD }),
    );
    const login = loggedIn.body as SessionBody;

    const secondRead = await record('the protected read with the login token', () =>
      request(server).get('/v1/auth/me').set('Authorization', `Bearer ${login.accessToken}`),
    );
    const principalWithLoginToken = secondRead.body as PrincipalBody;

    const expired = new AccessTokenService(
      SIGNING_SECRET,
      LIFETIME,
      new TestClock(new Date(Date.now() - (LIFETIME + 60) * 1000)),
    ).issue(registration.user.id, registration.tenant.id, 'owner').token;
    const forged = new AccessTokenService(OTHER_SECRET, LIFETIME, new TestClock(new Date())).issue(
      registration.user.id,
      registration.tenant.id,
      'owner',
    ).token;

    const badTokens: FailureBody[] = [];
    for (const refused of [
      { name: 'no header', headers: {} as Record<string, string> },
      { name: 'a malformed header', headers: { Authorization: 'Bearer' } },
      { name: 'a wrongly signed token', headers: { Authorization: `Bearer ${forged}` } },
      { name: 'an expired token', headers: { Authorization: `Bearer ${expired}` } },
    ]) {
      const answer = await record(`the protected read with ${refused.name}`, () =>
        request(server).get('/v1/auth/me').set(refused.headers),
      );
      badTokens.push(answer.body as FailureBody);
    }

    const duplicate = await record('the duplicate registration', () =>
      request(server)
        .post('/v1/auth/register')
        .send({ email: ADDRESS, password: PASSWORD, tenantName: TENANT_NAME }),
    );

    const validationFailure = await record(
      'the registration with a password the policy refuses',
      () =>
        request(server)
          .post('/v1/auth/register')
          .send({ email: 'journey-retry@example.com', password: 'short', tenantName: 'Retry Co' }),
    );
    const retried = await record('the registration with a conforming password', () =>
      request(server).post('/v1/auth/register').send({
        email: 'journey-retry@example.com',
        password: PASSWORD,
        tenantName: 'Retry Co',
      }),
    );

                                                       
    const second = await record('the second customer with the same display name', () =>
      request(server)
        .post('/v1/auth/register')
        .send({ email: 'journey-second@example.com', password: PASSWORD, tenantName: TENANT_NAME }),
    );
    const secondRegistration = second.body as SessionBody;

                                                               
    const crossing = new AccessTokenService(
      SIGNING_SECRET,
      LIFETIME,
      new TestClock(new Date()),
    ).issue(secondRegistration.user.id, registration.tenant.id, 'owner').token;
    const crossTenant = await record('the first customer addressing the second customer row', () =>
      request(server).get('/v1/auth/me').set('Authorization', `Bearer ${crossing}`),
    );

    const hash = String(
      (
        await application.query('SELECT password_hash FROM users WHERE id = $1', [
          registration.user.id,
        ])
      ).rows[0]?.['password_hash'],
    );

    return {
      steps,
      logLines: [...capture.lines],
      missingPlan: withoutPlan.body as FailureBody,
      registration,
      principalWithRegistrationToken,
      login,
      principalWithLoginToken,
      badTokens,
      duplicate: duplicate.body as FailureBody,
      validationFailure: validationFailure.body as FailureBody,
      retry: retried.body as SessionBody,
      second: secondRegistration,
      crossTenant: crossTenant.body as FailureBody,
      hash,
    };
  } finally {
    capture.restore();
  }
}

async function rowsFor(
  application: DatabaseClient,
  tenantId: string,
): Promise<{ readonly users: number; readonly subscriptions: number; readonly tenants: number }> {
  const tenants = await application.query('SELECT id FROM tenants WHERE id = $1', [tenantId]);
  const users = await application.query('SELECT id FROM users WHERE tenant_id = $1', [tenantId]);
  const subscriptions = await application.query(
    'SELECT id FROM subscriptions WHERE tenant_id = $1',
    [tenantId],
  );

  return {
    tenants: tenants.rows.length,
    users: users.rows.length,
    subscriptions: subscriptions.rows.length,
  };
}

   
                                                                    
  
                                                                                              
                                                                                              
                                                                               
   
function summarise(journey: Journey): unknown {
  return {
    steps: journey.steps.map((step) => [step.name, step.status]),
    tenant: {
      name: journey.registration.tenant.name,
      slug: journey.registration.tenant.slug,
    },
    user: {
      email: journey.registration.user.email,
      role: journey.registration.user.role,
    },
    subscription: {
      planCode: journey.registration.subscription.planCode,
      status: journey.registration.subscription.status,
      cancelAtPeriodEnd: journey.registration.subscription.cancelAtPeriodEnd,
    },
    principal: {
      tenant: journey.principalWithRegistrationToken.tenant.slug,
      role: journey.principalWithRegistrationToken.user.role,
      plan: journey.principalWithRegistrationToken.subscription.planCode,
    },
    refusals: {
      missingPlan: journey.missingPlan.error.code,
      duplicate: journey.duplicate.error.code,
      validation: journey.validationFailure.error.code,
      crossTenant: journey.crossTenant.error.code,
      badTokens: journey.badTokens.map((refused) => refused.error.code),
    },
    secondCustomer: journey.second.tenant.slug,
    retry: journey.retry.tenant.slug,
  };
}

describe('the identity journey', () => {
  beforeEach(() => {
                                                                                    
                                                                                    
                                                                            
    permitDestination('localhost', 9100);
  });

  let database: TestDatabase;
  let application: DatabaseClient;
  let service: RunningService;
  let server: Server;
  let journey: Journey;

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

    journey = await playJourney(server, application);
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-IDN-07 registers, reads the protected route, logs in, and reads it again', () => {
    console.log('the journey', journey.steps);

    expect(journey.registration.user.email).toBe(ADDRESS);
    expect(journey.registration.user.role).toBe('owner');
    expect(journey.registration.tenant.name).toBe(TENANT_NAME);
    expect(journey.registration.tenant.slug).toBe('ada-analytics');
    expect(journey.registration.subscription.planCode).toBe('free');
    expect(journey.registration.subscription.status).toBe('active');
    expect(journey.registration.expiresIn).toBe(LIFETIME);

    expect(journey.principalWithRegistrationToken.user.id).toBe(journey.registration.user.id);
    expect(journey.principalWithRegistrationToken.tenant.id).toBe(journey.registration.tenant.id);
    expect(journey.principalWithRegistrationToken.user.role).toBe('owner');
    expect(journey.principalWithRegistrationToken.subscription.planCode).toBe('free');

    expect(journey.login.accessToken).not.toBe(journey.registration.accessToken);
    expect(journey.login.user.id).toBe(journey.registration.user.id);
    expect(journey.login.tenant.id).toBe(journey.registration.tenant.id);

    expect(journey.principalWithLoginToken).toEqual(journey.principalWithRegistrationToken);
  });

  it('answers the statuses the contract names', () => {
    const statuses = new Map(journey.steps.map((step) => [step.name, step.status]));

    expect(statuses.get('the registration')).toBe(201);
    expect(statuses.get('the protected read with the registration token')).toBe(200);
    expect(statuses.get('the login')).toBe(200);
    expect(statuses.get('the protected read with the login token')).toBe(200);
    expect(statuses.get('the duplicate registration')).toBe(409);
    expect(statuses.get('the registration with a password the policy refuses')).toBe(400);
    expect(statuses.get('the registration with a conforming password')).toBe(201);
    expect(statuses.get('the second customer with the same display name')).toBe(201);
    expect(statuses.get('the first customer addressing the second customer row')).toBe(404);
  });

  it('leaves exactly one tenant, one user and one subscription for the caller', async () => {
    const rows = await rowsFor(application, journey.registration.tenant.id);

    expect(rows).toEqual({ tenants: 1, users: 1, subscriptions: 1 });
  });

  it('E2E-IDN-08 refuses a duplicate without disclosing anything', () => {
    const duplicate = journey.duplicate;

    expect(duplicate.error.code).toBe('USER_EXISTS');
    expect(Object.keys(duplicate)).toEqual(['error']);
    expect(Object.keys(duplicate.error).sort()).toEqual(['code', 'message', 'requestId']);

    const written = JSON.stringify(duplicate);
    expect(written).not.toContain(ADDRESS);
    expect(written).not.toContain(journey.registration.tenant.id);
    expect(written).not.toContain(journey.registration.tenant.slug);
    expect(written).not.toContain(journey.hash);
    expect(written).not.toContain('argon2');
    expect(written).not.toContain('19456');
  });

  it('refuses every bad token alike', () => {
    for (const refused of journey.badTokens) {
      expect(refused.error.code).toBe('UNAUTHORIZED');
      expect(refused.error.message).toBe(journey.badTokens[0]?.error.message);
      expect(refused.error.details).toBeUndefined();
    }

    const identifiers = new Set(journey.badTokens.map((refused) => refused.error.requestId));
    expect(identifiers.size).toBe(journey.badTokens.length);
  });

  it('refuses a registration whose password the policy refuses, and then completes', async () => {
    expect(journey.validationFailure.error.code).toBe('VALIDATION_ERROR');
    expect(journey.validationFailure.error.details?.fields?.map((field) => field.field)).toContain(
      'password',
    );

    expect(journey.retry.user.email).toBe('journey-retry@example.com');
    const rows = await rowsFor(application, journey.retry.tenant.id);
    expect(rows).toEqual({ tenants: 1, users: 1, subscriptions: 1 });
  });

  it('keeps two customers with the same display name apart', async () => {
    expect(journey.second.tenant.slug).toBe('ada-analytics-2');
    expect(journey.second.tenant.id).not.toBe(journey.registration.tenant.id);

    const first = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${journey.registration.accessToken}`);

    expect(first.status).toBe(200);
    expect((first.body as PrincipalBody).tenant.slug).toBe('ada-analytics');

    expect(journey.crossTenant.error.code).toBe('NOT_FOUND');
    expect(JSON.stringify(journey.crossTenant)).not.toContain(journey.second.tenant.id);
  });

  it('fails cleanly when the base plan is missing', async () => {
    expect(journey.missingPlan.error.code).toBe('INTERNAL_ERROR');
    expect(journey.missingPlan.error.details).toBeUndefined();
    expect(JSON.stringify(journey.missingPlan)).not.toContain('127.0.0.1');

    const rows = await rowsFor(application, journey.registration.tenant.id);
    expect(rows.users).toBe(1);
  });

  it('E2E-IDN-09 keeps every secret out of the bodies and the logs', () => {
    const bodies = journey.steps.map((step) => JSON.stringify(step.body)).join('\n');
    const logs = journey.logLines.join('\n');

    for (const secret of [PASSWORD, journey.hash, 'Authorization']) {
      expect(bodies).not.toContain(secret);
      expect(logs).not.toContain(secret);
    }

                                                                     
    for (const token of [journey.registration.accessToken, journey.login.accessToken]) {
      expect(logs).not.toContain(token);
    }
    expect(
      journey.steps
        .filter((step) => JSON.stringify(step.body).includes(journey.registration.accessToken))
        .map((step) => step.name),
    ).toEqual(['the registration']);
    expect(
      journey.steps
        .filter((step) => JSON.stringify(step.body).includes(journey.login.accessToken))
        .map((step) => step.name),
    ).toEqual(['the login']);

    for (const line of journey.logLines) {
      if (line.trim() === '') {
        continue;
      }
      const written = JSON.parse(line) as Record<string, unknown>;
      expect(written.requestId).toBeDefined();
      expect(written.route).toBeDefined();
      expect(written.method).toBeDefined();
      expect(written.status).toBeDefined();
    }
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
          PAYMENT_PROVIDER: 'mock',
          STRIPE_HOST: 'localhost',
          STRIPE_PORT: '9100',
          STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
          STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
          STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
          PUBLIC_BASE_URL: 'http://localhost:3200',
          PORT: String(port),
          NODE_ENV: 'test',
          DATABASE_URL: secondDatabase.url,
          DATABASE_STATEMENT_TIMEOUT_MS: '15000',
          MIGRATIONS_DIR: MIGRATIONS,
        },
        exit: jest.fn(),
      });

      const second = await playJourney(
        secondService.app.getHttpServer() as Server,
        secondApplication,
      );

      expect(summarise(second)).toEqual(summarise(journey));
      expect(second.registration.tenant.slug).toBe(journey.registration.tenant.slug);
      expect(second.principalWithRegistrationToken.tenant.slug).toBe(
        journey.principalWithRegistrationToken.tenant.slug,
      );
      expect(second.second.tenant.slug).toBe(journey.second.tenant.slug);
    } finally {
      await secondService?.app.close().catch(() => undefined);
      await secondApplication.close().catch(() => undefined);
      secondDatabase.stop();
    }
  }, 600_000);
});
