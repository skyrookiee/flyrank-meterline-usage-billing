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
import { captureLogLines, waitForLogLines } from '../helpers/log-capture';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                            
  
                                                                                            
                                                                                             
                                                                      
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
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
    readonly details?: {
      readonly fields?: readonly { readonly field: string; readonly reason: string }[];
    };
  };
}

class TestClock {
  constructor(private instant: Date) {}

  now(): Date {
    return this.instant;
  }
}

interface StoredRow {
  readonly user_id: string;
  readonly email: string;
  readonly role: string;
  readonly user_tenant_id: string;
  readonly tenant_name: string;
  readonly tenant_slug: string;
  readonly tenant_status: string;
  readonly plan_code: string;
  readonly subscription_status: string;
  readonly current_period_start: Date;
  readonly current_period_end: Date;
  readonly cancel_at_period_end: boolean;
  readonly subscription_tenant_id: string;
}

describe('the current principal', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let session: SessionBody;
  let other: SessionBody;
  let credentialBefore: string;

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
      .send({ email: 'principal@example.com', password: PASSWORD, tenantName: 'Principal Co' });
    session = registration.body as SessionBody;

    const second = await request(server)
      .post('/v1/auth/register')
      .send({ email: 'other@example.com', password: PASSWORD, tenantName: 'Other Co' });
    other = second.body as SessionBody;

    const stored = await application.query('SELECT password_hash FROM users WHERE id = $1', [
      session.user.id,
    ]);
    credentialBefore = String(stored.rows[0]?.['password_hash']);
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  async function storedRow(): Promise<StoredRow> {
    const answer = await application.query(
      `SELECT u.id AS user_id, u.email, u.role, u.tenant_id AS user_tenant_id,
              t.name AS tenant_name, t.slug AS tenant_slug, t.status AS tenant_status,
              s.plan_code, s.status AS subscription_status,
              s.current_period_start, s.current_period_end, s.cancel_at_period_end,
              s.tenant_id AS subscription_tenant_id
       FROM users u
       JOIN tenants t ON t.id = u.tenant_id
       JOIN subscriptions s ON s.tenant_id = u.tenant_id
       WHERE u.id = $1`,
      [session.user.id],
    );

    return answer.rows[0] as unknown as StoredRow;
  }

  it('E2E-IDN-05 answers with the user, the tenant, the role and the current plan', async () => {
    const response = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = response.body as SessionBody;
    const stored = await storedRow();

    expect(response.status).toBe(200);
    expect(body.user.id).toBe(stored.user_id);
    expect(body.user.email).toBe(stored.email);
    expect(body.user.role).toBe(stored.role);
    expect(body.tenant.id).toBe(stored.user_tenant_id);
    expect(body.tenant.name).toBe(stored.tenant_name);
    expect(body.tenant.slug).toBe(stored.tenant_slug);
    expect(body.tenant.status).toBe(stored.tenant_status);
    expect(body.subscription.planCode).toBe(stored.plan_code);
    expect(body.subscription.status).toBe(stored.subscription_status);
    expect(body.subscription.currentPeriodStart).toBe(
      new Date(stored.current_period_start).toISOString(),
    );
    expect(body.subscription.currentPeriodEnd).toBe(
      new Date(stored.current_period_end).toISOString(),
    );
    expect(body.subscription.cancelAtPeriodEnd).toBe(stored.cancel_at_period_end);
  });

  it('answers with the rows the store holds, and leaves the credential alone', async () => {
    await request(server).get('/v1/auth/me').set('Authorization', `Bearer ${session.accessToken}`);

    const stored = await application.query('SELECT password_hash FROM users WHERE id = $1', [
      session.user.id,
    ]);

    expect(String(stored.rows[0]?.['password_hash'])).toBe(credentialBefore);
    expect(credentialBefore).not.toBe(PASSWORD);
    expect(JSON.stringify(stored.rows[0])).not.toContain(PASSWORD);
  });

  it('reports the plan the subscription holds, not the plan the token was issued with', async () => {
    await application.query('UPDATE subscriptions SET plan_code = $2 WHERE tenant_id = $1', [
      session.tenant.id,
      'pro',
    ]);

    const response = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(response.status).toBe(200);
    expect((response.body as SessionBody).subscription.planCode).toBe('pro');

    await application.query('UPDATE subscriptions SET plan_code = $2 WHERE tenant_id = $1', [
      session.tenant.id,
      'free',
    ]);
  });

  it('reports the role the store holds, not the role the token carries', async () => {
    await application.query('UPDATE users SET role = $2 WHERE id = $1', [
      session.user.id,
      'member',
    ]);

    const response = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(response.status).toBe(200);
    expect((response.body as SessionBody).user.role).toBe('member');

    await application.query('UPDATE users SET role = $2 WHERE id = $1', [session.user.id, 'owner']);
  });

  it('reports a tenant whose display name changed', async () => {
    await application.query('UPDATE tenants SET name = $2 WHERE id = $1', [
      session.tenant.id,
      'Renamed Co',
    ]);

    const response = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(response.status).toBe(200);
    expect((response.body as SessionBody).tenant.name).toBe('Renamed Co');

    await application.query('UPDATE tenants SET name = $2 WHERE id = $1', [
      session.tenant.id,
      'Principal Co',
    ]);
  });

  it('reports a suspended tenant rather than refusing it', async () => {
    await application.query('UPDATE tenants SET status = $2 WHERE id = $1', [
      session.tenant.id,
      'suspended',
    ]);

    const response = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(response.status).toBe(200);
    expect((response.body as SessionBody).tenant.status).toBe('suspended');

    await application.query('UPDATE tenants SET status = $2 WHERE id = $1', [
      session.tenant.id,
      'active',
    ]);
  });

  it('E2E-IDN-06 answers the same whether or not the query string names another tenant', async () => {
    const plain = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const named = await request(server)
      .get(`/v1/auth/me?tenantId=${other.tenant.id}`)
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(plain.status).toBe(200);
    expect(named.status).toBe(200);
    expect(named.body).toEqual(plain.body);
  });

  it('refuses a body carrying a property the payload does not declare', async () => {
    const store = service.app.get(DatabaseClient);
    const spy = jest
      .spyOn(store, 'query')
      .mockImplementation(() => Promise.resolve({ rows: [], rowCount: 0 }));

    const response = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ tenantId: other.tenant.id });
    const body = response.body as FailureBody;

    console.log('the refusal for a body that declares nothing', body);

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details?.fields?.map((field) => field.field)).toEqual(['tenantId']);
    expect(spy).not.toHaveBeenCalled();

    spy.mockRestore();
  });

  it('names the same tenant every time for the same token', async () => {
    const first = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const second = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect((first.body as SessionBody).tenant.id).toBe(session.tenant.id);
    expect((second.body as SessionBody).tenant.id).toBe((first.body as SessionBody).tenant.id);
  });

  it('writes no client-supplied tenant identifier into a log line', async () => {
    const capture = captureLogLines();
    try {
      await request(server)
        .get(`/v1/auth/me?tenantId=${other.tenant.id}`)
        .set('Authorization', `Bearer ${session.accessToken}`);
      await request(server)
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .send({ tenantId: other.tenant.id });
      await waitForLogLines(capture, 2);
    } finally {
      capture.restore();
    }

    const written = capture.lines.join('\n');

    console.log('the lines the service wrote', capture.lines);

    expect(written).not.toContain(other.tenant.id);
    expect(written).not.toContain('tenantId');
    expect(written).not.toContain(session.tenant.id);
  });

  it('answers 404 and not 403 for a row that belongs to another tenant', async () => {
    const token = new AccessTokenService(SIGNING_SECRET, LIFETIME, new TestClock(new Date())).issue(
      session.user.id,
      other.tenant.id,
      'owner',
    ).token;

    const response = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    const body = response.body as FailureBody;

    console.log('the answer for another tenant', body);

    expect(response.status).toBe(404);
    expect(response.status).not.toBe(403);
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.message).toBe('The requested resource does not exist.');
    expect(body.error.details).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain(other.tenant.id);
    expect(JSON.stringify(body)).not.toContain(session.user.id);
  });

  it('reports a store that cannot be reached in the standard shape', async () => {
    await service.database.close();

    const response = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = response.body as FailureBody;

    console.log('the answer when the store is down', body);

    expect(response.status).toBe(500);
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(body.error.message).not.toContain('127.0.0.1');
    expect(body.error.details).toBeUndefined();

    const liveness = await request(server).get('/health');
    const readiness = await request(server).get('/health/ready');

    expect(liveness.status).toBe(200);
    expect(readiness.status).toBe(503);
  });
});
