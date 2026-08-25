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

const PAYLOAD = {
  email: 'ada@example.com',
  password: 'correct horse battery staple',
  tenantName: 'Ada Analytics',
};

interface RegistrationBody {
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

describe('the registration route', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let admin: DatabaseClient;
  let application: DatabaseClient;
  let applicationUrl: string;

  beforeAll(async () => {
    database = startTestDatabase();
    admin = new DatabaseClient({
      url: database.url,
      maxConnections: 2,
      statementTimeoutMs: 30_000,
    });

    await admin.query('CREATE DATABASE meterline_it_db_23_register');
    applicationUrl = database.url.replace(/\/[^/]*$/, '/meterline_it_db_23_register');
    application = new DatabaseClient({
      url: applicationUrl,
      maxConnections: 4,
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
        STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
        PUBLIC_BASE_URL: 'http://localhost:3200',
        PORT: String(port),
        NODE_ENV: 'test',
        DATABASE_URL: applicationUrl,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    await admin?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-IDN-03 creates one tenant, one owner user, and one base subscription', async () => {
    const response = await request(server)
      .post('/v1/auth/register')
      .send({ ...PAYLOAD, email: 'ada@example.com' });
    const body = response.body as RegistrationBody;

    console.log('the registration answer', body);

    expect(response.status).toBe(201);
    expect(body.tokenType).toBe('Bearer');
    expect(body.expiresIn).toBe(86_400);
    expect(body.user.email).toBe('ada@example.com');
    expect(body.user.role).toBe('owner');
    expect(body.tenant.name).toBe('Ada Analytics');
    expect(body.tenant.slug).toBe('ada-analytics');
    expect(body.subscription.planCode).toBe('free');
    expect(body.subscription.status).toBe('active');
    expect(response.headers['x-request-id']).toBeTruthy();

    const rows = await application.query(
      `SELECT
         (SELECT count(*)::int FROM tenants) AS tenants,
         (SELECT count(*)::int FROM users) AS users,
         (SELECT count(*)::int FROM subscriptions) AS subscriptions`,
    );

    console.log('the three rows', rows.rows[0]);

    expect(rows.rows[0]?.['tenants']).toBe(1);
    expect(rows.rows[0]?.['users']).toBe(1);
    expect(rows.rows[0]?.['subscriptions']).toBe(1);
  });

  it('binds the user and the subscription to the created tenant', async () => {
    const response = await request(server)
      .post('/v1/auth/register')
      .send({ ...PAYLOAD, email: 'grace@example.com' });
    const body = response.body as RegistrationBody;

    const rows = await application.query(
      `SELECT
         (SELECT tenant_id FROM users WHERE email = $1) AS user_tenant,
         (SELECT tenant_id FROM subscriptions WHERE tenant_id = $2) AS subscription_tenant,
         (SELECT plan_code FROM subscriptions WHERE tenant_id = $2) AS plan_code,
         (SELECT status FROM subscriptions WHERE tenant_id = $2) AS status,
         (SELECT password_hash FROM users WHERE email = $1) AS credential`,
      ['grace@example.com', body.tenant.id],
    );
    const row = rows.rows[0] as Record<string, unknown>;

    console.log('the created rows', row);

    expect(row['user_tenant']).toBe(body.tenant.id);
    expect(row['subscription_tenant']).toBe(body.tenant.id);
    expect(row['plan_code']).toBe('free');
    expect(row['status']).toBe('active');
    expect(String(row['credential'])).toMatch(/^\$argon2id\$v=19\$m=19456,p=1,t=2\$/);
    expect(String(row['credential'])).not.toContain(PAYLOAD.password);
  });

  it('issues a token that names the created user, the created tenant, and the role', async () => {
    const response = await request(server)
      .post('/v1/auth/register')
      .send({ ...PAYLOAD, email: 'linus@example.com' });
    const body = response.body as RegistrationBody;

    const claims = claimsOf(body.accessToken, SIGNING_SECRET);

    expect(claims['sub']).toBe(body.user.id);
    expect(claims['tid']).toBe(body.tenant.id);
    expect(claims['role']).toBe('owner');
    expect(Number(claims['exp']) - Number(claims['iat'])).toBe(86_400);
  });

  it('refuses an invalid payload, names every offending field, and writes nothing', async () => {
    const before = await application.query('SELECT (SELECT count(*)::int FROM tenants) AS tenants');

    const response = await request(server)
      .post('/v1/auth/register')
      .send({ email: 'not-an-address', password: 'short', tenantName: 'a' });
    const body = response.body as FailureBody;

    console.log('the refusal', body);

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.requestId).toBeTruthy();
    expect(body.error.details?.fields?.map((field) => field.field)).toEqual([
      'email',
      'password',
      'tenantName',
    ]);

    const after = await application.query('SELECT (SELECT count(*)::int FROM tenants) AS tenants');
    expect(after.rows[0]?.['tenants']).toBe(before.rows[0]?.['tenants']);
  });

  it('refuses an undeclared property and names it', async () => {
    const response = await request(server)
      .post('/v1/auth/register')
      .send({ ...PAYLOAD, email: 'mallory@example.com', slug: 'chosen-by-the-caller' });
    const body = response.body as FailureBody;

    expect(response.status).toBe(400);
    expect(body.error.details?.fields?.map((field) => field.field)).toContain('slug');

    const rows = await application.query(
      "SELECT count(*)::int AS total FROM tenants WHERE slug = 'chosen-by-the-caller'",
    );
    expect(rows.rows[0]?.['total']).toBe(0);
  });

  it('IT-IDN-04 refuses a duplicate address and discloses nothing about the existing user', async () => {
    const first = await request(server)
      .post('/v1/auth/register')
      .send({ ...PAYLOAD, email: 'duplicate@example.com' });
    const firstBody = first.body as RegistrationBody;

    const before = await application.query(
      "SELECT password_hash FROM users WHERE email = 'duplicate@example.com'",
    );

    const response = await request(server)
      .post('/v1/auth/register')
      .send({ ...PAYLOAD, email: 'duplicate@example.com', tenantName: 'Another Name' });
    const body = response.body as FailureBody;

    console.log('the duplicate refusal', body);

    expect(response.status).toBe(409);
    expect(body.error.code).toBe('USER_EXISTS');
    expect(body.error.message).toBe('That address is already registered.');
    expect(response.text).not.toContain(firstBody.tenant.id);
    expect(response.text).not.toContain(firstBody.user.id);
    expect(response.text).not.toContain(firstBody.tenant.name);
    expect(response.text).not.toContain('argon2');
    expect(response.text).not.toContain('19456');

    const after = await application.query(
      "SELECT password_hash FROM users WHERE email = 'duplicate@example.com'",
    );
    expect(after.rows[0]?.['password_hash']).toBe(before.rows[0]?.['password_hash']);
  });

  it('matches an address without regard to case', async () => {
    await request(server)
      .post('/v1/auth/register')
      .send({ ...PAYLOAD, email: 'case@example.com' });

    const response = await request(server)
      .post('/v1/auth/register')
      .send({ ...PAYLOAD, email: 'CASE@example.com' });
    const body = response.body as FailureBody;

    expect(response.status).toBe(409);
    expect(body.error.code).toBe('USER_EXISTS');

    const rows = await application.query(
      "SELECT email FROM users WHERE email = 'case@example.com'",
    );
    expect(rows.rows[0]?.['email']).toBe('case@example.com');
  });

  it('creates a tenant from a taken display name, with the collision suffix', async () => {
    const first = await request(server)
      .post('/v1/auth/register')
      .send({ ...PAYLOAD, email: 'first@example.com', tenantName: 'Taken Name' });
    const firstBody = first.body as RegistrationBody;

    const second = await request(server)
      .post('/v1/auth/register')
      .send({ ...PAYLOAD, email: 'second@example.com', tenantName: 'Taken Name' });
    const secondBody = second.body as RegistrationBody;

    expect(second.status).toBe(201);
    expect(firstBody.tenant.slug).toBe('taken-name');
    expect(secondBody.tenant.slug).toBe('taken-name-2');
    expect(secondBody.tenant.id).not.toBe(firstBody.tenant.id);

    const existing = await application.query('SELECT name, slug FROM tenants WHERE id = $1', [
      firstBody.tenant.id,
    ]);
    expect(existing.rows[0]?.['slug']).toBe('taken-name');
  });

  it('leaves no row behind when the subscription write fails', async () => {
                                                                                               
                                                                               
    await application.query('DELETE FROM subscriptions');
    await application.query("DELETE FROM plans WHERE code = 'free'");

    const before = await application.query(
      `SELECT
         (SELECT count(*)::int FROM tenants) AS tenants,
         (SELECT count(*)::int FROM users) AS users,
         (SELECT count(*)::int FROM subscriptions) AS subscriptions`,
    );

    const response = await request(server)
      .post('/v1/auth/register')
      .send({ ...PAYLOAD, email: 'rollback@example.com' });
    const body = response.body as FailureBody;

    console.log('the rolled-back registration', body);

    expect(response.status).toBe(500);
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(response.text).not.toContain('plans');
    expect(response.text).not.toContain('foreign key');

    const after = await application.query(
      `SELECT
         (SELECT count(*)::int FROM tenants) AS tenants,
         (SELECT count(*)::int FROM users) AS users,
         (SELECT count(*)::int FROM subscriptions) AS subscriptions`,
    );

    console.log('the rows after the rollback', after.rows[0]);

    expect(after.rows[0]?.['tenants']).toBe(before.rows[0]?.['tenants']);
    expect(after.rows[0]?.['users']).toBe(before.rows[0]?.['users']);
    expect(after.rows[0]?.['subscriptions']).toBe(before.rows[0]?.['subscriptions']);
  });

  it('still answers its health endpoints', async () => {
    const liveness = await request(server).get('/health');
    const readiness = await request(server).get('/health/ready');

    expect(liveness.status).toBe(200);
    expect(readiness.status).toBe(200);
  });
});
