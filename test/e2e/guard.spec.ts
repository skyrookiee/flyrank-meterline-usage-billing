import { createHmac } from 'node:crypto';
import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { AccessTokenService } from '../../src/identity/access-token';
import { CurrentPrincipalQuery } from '../../src/identity/current-principal';
import { reserveFreePort } from '../helpers/app-process';
import { captureLogLines, waitForEventLines, waitForLogLines } from '../helpers/log-capture';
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
    readonly details?: unknown;
  };
}

class TestClock {
  constructor(private instant: Date) {}

  now(): Date {
    return this.instant;
  }
}

function tokenWith(payload: Record<string, unknown>, secret: string): string {
  const head = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), 'utf8').toString(
    'base64url',
  );
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${signature}`;
}

                                                                                 
function refusalCases(session: SessionBody): {
  readonly name: string;
  readonly headers: Record<string, string | string[]>;
}[] {
  const now = Math.floor(Date.now() / 1000);

  const expired = new AccessTokenService(
    SIGNING_SECRET,
    LIFETIME,
    new TestClock(new Date((now - LIFETIME - 60) * 1000)),
  ).issue('user-1', 'tenant-1', 'owner').token;

  const notYetValid = tokenWith(
    {
      sub: session.user.id,
      tid: session.tenant.id,
      role: 'owner',
      iat: now,
      exp: now + LIFETIME,
      nbf: now + 3600,
    },
    SIGNING_SECRET,
  );

  const other = new AccessTokenService(OTHER_SECRET, LIFETIME, new TestClock(new Date()));

  return [
    { name: 'absent', headers: {} },
    { name: 'no space', headers: { Authorization: `Bearer${session.accessToken}` } },
    { name: 'empty token', headers: { Authorization: 'Bearer ' } },
    { name: 'another scheme', headers: { Authorization: `Basic ${session.accessToken}` } },
    {
      name: 'twice',
      headers: { Authorization: [`Bearer ${session.accessToken}`, 'Bearer other'] },
    },
    {
      name: 'wrong secret',
      headers: { Authorization: `Bearer ${other.issue('user-1', 'tenant-1', 'owner').token}` },
    },
    { name: 'malformed', headers: { Authorization: 'Bearer not-a-token' } },
    { name: 'expired', headers: { Authorization: `Bearer ${expired}` } },
    { name: 'not yet valid', headers: { Authorization: `Bearer ${notYetValid}` } },
  ];
}

                                                                                    
function comparableLine(line: Record<string, unknown>): string {
  return JSON.stringify({ ...line, ts: null, requestId: null });
}

describe('the protected route', () => {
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

    const registration = await request(server)
      .post('/v1/auth/register')
      .send({ email: 'guard@example.com', password: PASSWORD, tenantName: 'Guard Co' });
    session = registration.body as SessionBody;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('answers a valid token with the caller, its tenant and its plan', async () => {
    const response = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = response.body as SessionBody;

    expect(response.status).toBe(200);
    expect(body.user.id).toBe(session.user.id);
    expect(body.user.email).toBe('guard@example.com');
    expect(body.user.role).toBe('owner');
    expect(body.tenant.id).toBe(session.tenant.id);
    expect(body.tenant.name).toBe('Guard Co');
    expect(body.tenant.slug).toBe('guard-co');
    expect(body.tenant.status).toBe('active');
    expect(body.subscription.planCode).toBe('free');
    expect(body.subscription.status).toBe('active');
    expect(body.subscription.cancelAtPeriodEnd).toBe(false);
  });

  it('E2E-IDN-03 refuses every way of failing, with one answer', async () => {
    const principal = service.app.get(CurrentPrincipalQuery);
    const spy = jest.spyOn(principal, 'read');

    const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, new TestClock(new Date()));

    const capture = captureLogLines();
    const answers: FailureBody[] = [];
    let guardLines: Record<string, unknown>[] = [];
    try {
      for (const refused of refusalCases(session)) {
        const response = await request(server).get('/v1/auth/me').set(refused.headers);
        answers.push(response.body as FailureBody);
        expect(response.status).toBe(401);
      }
      guardLines = await waitForEventLines(capture, 'auth.guard', 9);
    } finally {
      capture.restore();
    }

    console.log(
      'the refusals',
      answers.map((answer) => ({ code: answer.error.code, message: answer.error.message })),
    );

    for (const answer of answers) {
      expect(answer.error.code).toBe('UNAUTHORIZED');
      expect(answer.error.message).toBe(answers[0]?.error.message);
      expect(answer.error.details).toBeUndefined();
    }
    expect(spy).not.toHaveBeenCalled();
    expect(issued.issue('user-1', 'tenant-1', 'owner').token).toBeTruthy();

                                                                                      
                                                                            
    console.log('the guard lines', guardLines);

    expect(guardLines.length).toBe(9);
    const requestIds = new Set<string>();
    for (const line of guardLines) {
      expect(line.level).toBe('warn');
      expect(line.route).toBe('/v1/auth/me');
      expect(line.method).toBe('GET');
      expect(line.status).toBe(401);
      expect(line.outcome).toBe('refused');
      expect(typeof line.requestId).toBe('string');
      requestIds.add(String(line.requestId));
    }
    expect(requestIds.size).toBe(9);
    expect(new Set(guardLines.map(comparableLine)).size).toBe(1);
  });

  it('writes no credential into a log line', async () => {
    const capture = captureLogLines();
    let refusedRequestId = '';
    let guardLines: Record<string, unknown>[] = [];
    try {
      await request(server)
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${session.accessToken}`);
      const refused = await request(server)
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${session.accessToken.slice(0, -3)}wrong`);
      refusedRequestId = (refused.body as FailureBody).error.requestId;
      await waitForLogLines(capture, 2);
      guardLines = await waitForEventLines(capture, 'auth.guard', 1);
    } finally {
      capture.restore();
    }

    console.log('the log lines', capture.lines);

    expect(capture.lines.length).toBeGreaterThan(0);
    for (const line of capture.lines) {
      expect(line).not.toContain(session.accessToken);
      expect(line).not.toContain(`${session.accessToken.slice(0, -3)}wrong`);
      expect(line).not.toContain('Authorization');
      expect(line).not.toContain('Bearer');
    }

                                                                                            
    expect(guardLines.length).toBe(1);
    expect(guardLines[0]?.requestId).toBe(refusedRequestId);
    expect(guardLines[0]?.route).toBe('/v1/auth/me');
    expect(guardLines[0]?.method).toBe('GET');
    expect(guardLines[0]?.status).toBe(401);
    expect(Object.keys(guardLines[0] ?? {}).sort()).toEqual([
      'event',
      'level',
      'method',
      'outcome',
      'requestId',
      'route',
      'status',
      'ts',
    ]);
  });

  it('refuses an invalid token before it looks at the body', async () => {
    const response = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', 'Bearer not-a-token')
      .send({ tenantId: 'a-tenant-the-caller-does-not-belong-to' });

    expect(response.status).toBe(401);
    expect((response.body as FailureBody).error.code).toBe('UNAUTHORIZED');
  });
});

describe('the guard when the database is unreachable', () => {
  let service: RunningService;
  let server: Server;

  beforeAll(async () => {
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
        DATABASE_URL: 'postgresql://meterline:a-password@127.0.0.1:1/meterline',
        DATABASE_STATEMENT_TIMEOUT_MS: '2000',
        MIGRATIONS_DIR: MIGRATIONS,
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
  });

  it('admits a valid token and reports the store failure in the standard shape', async () => {
    const token = new AccessTokenService(SIGNING_SECRET, LIFETIME, new TestClock(new Date())).issue(
      'user-1',
      'tenant-1',
      'owner',
    ).token;

    const response = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    const body = response.body as FailureBody;

    console.log('the answer when the store is down', body);

    expect(response.status).not.toBe(401);
    expect(response.status).toBe(500);
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(body.error.message).not.toContain('127.0.0.1');
  });

  it('keeps the probes answering', async () => {
    const liveness = await request(server).get('/health');
    const readiness = await request(server).get('/health/ready');

    expect(liveness.status).toBe(200);
    expect(readiness.status).toBe(503);
  });
});

describe('the public route surface', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;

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
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-IDN-04 answers every public route with no token', async () => {
    const liveness = await request(server).get('/health');
    const readiness = await request(server).get('/health/ready');
    const registration = await request(server)
      .post('/v1/auth/register')
      .send({ email: 'public@example.com', password: PASSWORD, tenantName: 'Public Co' });
    const login = await request(server)
      .post('/v1/auth/login')
      .send({ email: 'public@example.com', password: PASSWORD });
    const webhook = await request(server).post('/v1/webhooks/stripe').send({});
    const catalogue = await request(server).get('/v1/plans');

    console.log('the public routes', {
      liveness: liveness.status,
      readiness: readiness.status,
      registration: registration.status,
      login: login.status,
      webhook: webhook.status,
      catalogue: catalogue.status,
    });

    expect(liveness.status).toBe(200);
    expect(readiness.status).toBe(200);
    expect(registration.status).toBe(201);
    expect(login.status).toBe(200);
    expect(webhook.status).not.toBe(401);
    expect(catalogue.status).toBe(200);
  });

  it('answers any other route with a refusal', async () => {
    const response = await request(server).get('/v1/auth/me');

    expect(response.status).toBe(401);
    expect((response.body as FailureBody).error.code).toBe('UNAUTHORIZED');
  });
});
