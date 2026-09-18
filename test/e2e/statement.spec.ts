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
  readonly user: { readonly id: string; readonly email: string };
  readonly tenant: { readonly id: string; readonly name: string; readonly slug: string };
  readonly subscription: {
    readonly planCode: string;
    readonly currentPeriodStart: string;
    readonly currentPeriodEnd: string;
  };
}

interface StatementLine {
  readonly eventId: string;
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly costUsd: string;
  readonly pricingVersion: string;
  readonly createdAt: string;
}

interface StatementBody {
  readonly period: { readonly start: string; readonly end: string };
  readonly plan: { readonly code: string; readonly name: string };
  readonly dimensions: {
    readonly apiCall: { readonly used: number; readonly limit: number; readonly costNano: number };
    readonly aiToken: { readonly used: number; readonly limit: number; readonly costNano: number };
  };
  readonly lines: readonly StatementLine[];
  readonly totals: {
    readonly costNano: number;
    readonly costUsd: string;
  };
  readonly pricing: { readonly version: string };
  readonly generatedAt: string;
}

interface FailureBody {
  readonly error: { readonly code: string };
}

describe('the monthly statement', () => {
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

    session = (await register('Statement Co', 'statement@example.com')).body as SessionBody;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-RPT-06 reads the statement of the period the customer was charged in', async () => {
    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('Idempotency-Key', 'statement-call-1')
      .send({});
    expect(metered.status).toBe(201);

    const answer = await request(server)
      .get('/v1/statements')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as StatementBody;

    console.log('the statement', JSON.stringify(body));

    expect(answer.status).toBe(200);
    expect(body.period.start).toBe(session.subscription.currentPeriodStart);
    expect(body.period.end).toBe(session.subscription.currentPeriodEnd);
    expect(body.plan.code).toBe('free');

    expect(body.lines).toHaveLength(1);
    expect(body.lines[0]?.dimension).toBe('api_call');
    expect(body.lines[0]?.quantity).toBe(1);
    expect(body.lines[0]?.costNano).toBe(2000000);
    expect(body.lines[0]?.costUsd).toBe('0.002000');
    expect(body.lines[0]?.pricingVersion).toBe('v1');
    expect(body.lines[0]?.eventId).toEqual(expect.any(String));

    expect(body.dimensions.apiCall.used).toBe(1);
    expect(body.dimensions.apiCall.limit).toBe(1000);
    expect(body.dimensions.apiCall.costNano).toBe(2000000);
    expect(body.dimensions.aiToken.used).toBe(0);
    expect(body.totals.costNano).toBe(body.lines.reduce((total, line) => total + line.costNano, 0));
    expect(body.totals.costUsd).toBe('0.002000');
    expect(body.pricing.version).toBe('v1');
    expect(body.generatedAt).toEqual(expect.any(String));

    const report = await request(server)
      .get('/v1/usage')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const reported = report.body as {
      readonly dimensions: {
        readonly apiCall: { readonly used: number; readonly costNano: number };
      };
      readonly totals: { readonly costNano: number };
    };

    expect(reported.dimensions.apiCall.used).toBe(body.dimensions.apiCall.used);
    expect(reported.dimensions.apiCall.costNano).toBe(body.dimensions.apiCall.costNano);
    expect(reported.totals.costNano).toBe(body.totals.costNano);
  });

  it('E2E-RPT-06 keeps another customer out of the statement and refuses a call with no token', async () => {
    const other = (await register('Other Statement Co', 'other-statement@example.com'))
      .body as SessionBody;

    const theirs = await request(server)
      .get('/v1/statements')
      .set('Authorization', `Bearer ${other.accessToken}`);
    const theirBody = theirs.body as StatementBody;

    expect(theirs.status).toBe(200);
    expect(theirBody.lines).toHaveLength(0);
    expect(theirBody.totals.costNano).toBe(0);

    const anonymous = await request(server).get('/v1/statements');
    const failure = anonymous.body as FailureBody;

    expect(anonymous.status).toBe(401);
    expect(failure.error.code).toBe('UNAUTHORIZED');
  });

  async function register(tenantName: string, email: string): Promise<request.Response> {
    return request(server)
      .post('/v1/auth/register')
      .send({ email, password: PASSWORD, tenantName });
  }
});
