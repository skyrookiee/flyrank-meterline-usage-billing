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
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                           
  
                                                                                                
                                                                                                 
                                                                                                  
                               
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const LIFETIME = 86_400;
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
  };
}

                                                              
const ROUTES = [
  { method: 'get', path: '/v1/jobs' },
  { method: 'get', path: '/v1/reconciliation' },
  { method: 'get', path: '/v1/alerts' },
] as const;

describe("the operator's routes over HTTP", () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let owner: SessionBody;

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

    owner = await register('operator@example.com', 'Operator Co');
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-RPT-03 answers an owner on every list', async () => {
    for (const route of ROUTES) {
      const response = await request(server)
        .get(route.path)
        .set('Authorization', `Bearer ${owner.accessToken}`);

      expect(response.status).toBe(200);
      expect((response.body as { readonly items: readonly unknown[] }).items).toBeInstanceOf(Array);
    }
  });

  it('E2E-RPT-03 refuses a member on every list', async () => {
    for (const route of ROUTES) {
      const response = await request(server)
        .get(route.path)
        .set('Authorization', `Bearer ${memberToken(owner.tenant.id)}`);

      expect(response.status).toBe(403);
      const body = response.body as FailureBody;
      expect(body.error.code).toBe('FORBIDDEN');
      expect(body.error.requestId).toBeDefined();
    }
  });

  it('E2E-RPT-03 answers an owner that triggers a job', async () => {
    const response = await request(server)
      .post('/v1/jobs/usage-rollup/run')
      .set('Authorization', `Bearer ${owner.accessToken}`);

    expect(response.status).toBe(202);
    expect((response.body as { readonly jobName: string }).jobName).toBe('usage-rollup');
  });

  it('E2E-RPT-03 refuses a member that triggers a job', async () => {
    const response = await request(server)
      .post('/v1/jobs/usage-rollup/run')
      .set('Authorization', `Bearer ${memberToken(owner.tenant.id)}`);

    expect(response.status).toBe(403);
    expect((response.body as FailureBody).error.code).toBe('FORBIDDEN');
  });

  it('E2E-RPT-03 refuses a call that carries no credential', async () => {
    for (const route of ROUTES) {
      const response = await request(server).get(route.path);

      expect(response.status).toBe(401);
      expect((response.body as FailureBody).error.code).toBe('UNAUTHORIZED');
    }
  });

  async function register(email: string, tenantName: string): Promise<SessionBody> {
    const response = await request(server)
      .post('/v1/auth/register')
      .send({ email, password: PASSWORD, tenantName });

    expect(response.status).toBe(201);
    return response.body as SessionBody;
  }
});

                                                                                               
function memberToken(tenantId: string): string {
  const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, { now: () => new Date() }).issue(
    '33333333-3333-4333-8333-333333333333',
    tenantId,
    'member',
  );
  return issued.token;
}
