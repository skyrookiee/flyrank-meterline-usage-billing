import { createHmac } from 'node:crypto';
import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                             
  
                                                                                        
                                                                                           
                                                                                        
                   
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';

interface SessionBody {
  readonly accessToken: string;
  readonly tokenType: string;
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

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: { readonly fields?: readonly { field: string; reason: string }[] };
  };
}

   
                                                                   
  
                                                                                             
                                              
   
function claimsOf(token: string, secret: string): Record<string, unknown> {
  const parts = token.split('.');
  const head = parts[0] as string;
  const body = parts[1] as string;
  const signature = parts[2] as string;

  expect(signature).toBe(
    createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url'),
  );

  return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
}

async function rowsOf(database: DatabaseClient): Promise<string> {
  const answer = await database.query(
    `SELECT
       (SELECT count(*)::int FROM tenants) AS tenants,
       (SELECT count(*)::int FROM users) AS users,
       (SELECT count(*)::int FROM subscriptions) AS subscriptions,
       (SELECT md5(coalesce(string_agg(id::text || email || password_hash, ',' ORDER BY id), ''))
          FROM users) AS users_digest`,
  );

  return JSON.stringify(answer.rows[0]);
}

describe('the login journey', () => {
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

    await request(server)
      .post('/v1/auth/register')
      .send({ email: 'ada@example.com', password: PASSWORD, tenantName: 'Ada Analytics' });
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-IDN-01 exchanges a valid credential for a token and the current tenant and plan', async () => {
    const response = await request(server)
      .post('/v1/auth/login')
      .send({ email: 'ada@example.com', password: PASSWORD });
    const body = response.body as SessionBody;

    console.log('the login answer', body);

    expect(response.status).toBe(200);
    expect(body.tokenType).toBe('Bearer');
    expect(body.expiresIn).toBe(86_400);
    expect(body.user.email).toBe('ada@example.com');
    expect(body.user.role).toBe('owner');
    expect(body.tenant.name).toBe('Ada Analytics');
    expect(body.tenant.slug).toBe('ada-analytics');
    expect(body.subscription.planCode).toBe('free');
    expect(body.subscription.status).toBe('active');
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('issues a token that names the user and its tenant', async () => {
    const response = await request(server)
      .post('/v1/auth/login')
      .send({ email: 'ada@example.com', password: PASSWORD });
    const body = response.body as SessionBody;

    const claims = claimsOf(body.accessToken, SIGNING_SECRET);

    expect(claims['sub']).toBe(body.user.id);
    expect(claims['tid']).toBe(body.tenant.id);
    expect(claims['role']).toBe('owner');
    expect(Number(claims['exp']) - Number(claims['iat'])).toBe(86_400);
  });

  it('matches the address without regard to case', async () => {
    const response = await request(server)
      .post('/v1/auth/login')
      .send({ email: 'ADA@Example.com', password: PASSWORD });
    const body = response.body as SessionBody;

    expect(response.status).toBe(200);
    expect(body.user.email).toBe('ada@example.com');
  });

  it('refuses a wrong password', async () => {
    const response = await request(server)
      .post('/v1/auth/login')
      .send({ email: 'ada@example.com', password: 'the wrong password' });
    const body = response.body as FailureBody;

    console.log('the wrong-password refusal', body);

    expect(response.status).toBe(401);
    expect(body.error.code).toBe('UNAUTHORIZED');
    expect(response.text).not.toContain('accessToken');
  });

  it('refuses an unknown address with a body identical to the wrong password', async () => {
    const wrong = await request(server)
      .post('/v1/auth/login')
      .send({ email: 'ada@example.com', password: 'the wrong password' });
    const unknown = await request(server)
      .post('/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'the wrong password' });

    const wrongBody = wrong.body as FailureBody;
    const unknownBody = unknown.body as FailureBody;

    console.log('the two refusals', { wrong: wrongBody, unknown: unknownBody });

    expect(unknown.status).toBe(401);
    expect(unknownBody.error.code).toBe(wrongBody.error.code);
    expect(unknownBody.error.message).toBe(wrongBody.error.message);
    expect(unknownBody.error.requestId).not.toBe(wrongBody.error.requestId);
    expect(unknownBody.error.requestId).toBeTruthy();
  });

  it('refuses a missing password and an over-long one, naming the field', async () => {
    const missing = await request(server).post('/v1/auth/login').send({ email: 'ada@example.com' });
    const missingBody = missing.body as FailureBody;

    const overLong = await request(server)
      .post('/v1/auth/login')
      .send({ email: 'ada@example.com', password: 'a'.repeat(201) });
    const overLongBody = overLong.body as FailureBody;

    expect(missing.status).toBe(400);
    expect(missingBody.error.code).toBe('VALIDATION_ERROR');
    expect(missingBody.error.details?.fields?.map((field) => field.field)).toEqual(['password']);

    expect(overLong.status).toBe(400);
    expect(overLongBody.error.code).toBe('VALIDATION_ERROR');
    expect(overLongBody.error.details?.fields?.map((field) => field.field)).toEqual(['password']);
  });

  it('changes no row of the store', async () => {
    const before = await rowsOf(application);

    await request(server)
      .post('/v1/auth/login')
      .send({ email: 'ada@example.com', password: PASSWORD });
    await request(server)
      .post('/v1/auth/login')
      .send({ email: 'ada@example.com', password: 'the wrong password' });
    await request(server)
      .post('/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'the wrong password' });
    await request(server).post('/v1/auth/login').send({ email: 'ada@example.com' });

    expect(await rowsOf(application)).toBe(before);
  });

  it('still answers its health endpoints', async () => {
    const liveness = await request(server).get('/health');
    const readiness = await request(server).get('/health/ready');

    expect(liveness.status).toBe(200);
    expect(readiness.status).toBe(200);
  });
});
