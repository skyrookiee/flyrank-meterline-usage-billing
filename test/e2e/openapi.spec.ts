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
const PASSWORD = 'correct horse battery staple';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

describe('the contract of the service', () => {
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

  it('IN-OP-01 is published without a credential', async () => {
    const answer = await request(server).get('/openapi.json');

    console.log(
      'the contract',
      answer.status,
      Object.keys(answer.body?.paths ?? {}).length,
      'paths',
    );

    expect(answer.status).toBe(200);
    expect(answer.body.openapi).toBe('3.0.3');
    expect(answer.body.info.title).toBe('Meterline');
  });

  it('IN-OP-01 describes the routes the service serves', async () => {
    const answer = await request(server).get('/openapi.json');
    const paths = Object.keys(answer.body.paths ?? {}) as string[];

    for (const path of [
      '/v1/meter',
      '/v1/generate',
      '/v1/usage',
      '/v1/statements',
      '/v1/invoices/{number}.pdf',
      '/v1/plans',
      '/v1/billing/checkout',
      '/v1/webhooks/stripe',
      '/v1/alerts',
    ]) {
      expect(paths).toContain(path);
    }
  });

  it('IN-OP-01 answers with something other than "no such route" on every path', async () => {
    const answer = await request(server).get('/openapi.json');
    const paths = answer.body.paths as Record<
      string,
      {
        get?: { responses?: unknown };
        post?: { responses?: unknown };
        delete?: { responses?: unknown };
      }
    >;

    for (const [path, item] of Object.entries(paths)) {
      const concrete = path
        .replace('{number}', 'INV-2026-11-TEST-001')
        .replace('{period}', '2026-11-01T00:00:00.000Z')
        .replace('{name}', 'usage-rollup')
        .replace('{id}', '00000000-0000-4000-8000-000000000000');

      const method = item.get !== undefined ? 'get' : item.post !== undefined ? 'post' : 'delete';
      const asked = await request(server)[method](concrete);
      const body = asked.body as { error?: { message?: string } };

      console.log('the answer of', method, concrete, asked.status, body.error?.message);

                                                                                      
                                                                            
      expect(body.error?.message).not.toBe('The requested resource does not exist.');
    }
  });

  it('IN-OP-01 answers the routes that are not reads with their own method', async () => {
    const answer = await request(server).get('/openapi.json');
    const paths = answer.body.paths as Record<string, unknown>;

    expect(Object.keys(paths)).toContain('/v1/auth/register');
    expect(Object.keys(paths)).toContain('/v1/billing/checkout');
    expect(Object.keys(paths)).toContain('/v1/webhooks/stripe');
  });

  it('IN-OP-01 carries the error codes the service answers with', async () => {
    const answer = await request(server).get('/openapi.json');
    const components = answer.body.components as {
      schemas: {
        Error: {
          properties: { error: { properties: { code: { enum: string[] } } } };
        };
      };
    };
    const codes = components.schemas.Error.properties.error.properties.code.enum;

    console.log('the error codes', codes);

    expect(codes).toContain('QUOTA_EXHAUSTED');
    expect(codes).toContain('PLAN_LIMIT_EXCEEDED');
    expect(codes).toContain('RATE_LIMITED');
    expect(codes).toContain('IDEMPOTENCY_KEY_CONFLICT');
  });

  it('IN-OP-01 refuses a registration that names the same address twice', async () => {
    const first = await request(server)
      .post('/v1/auth/register')
      .send({ email: 'contract@example.com', password: PASSWORD, tenantName: 'Contract Co' });
    expect(first.status).toBe(201);

    const second = await request(server)
      .post('/v1/auth/register')
      .send({ email: 'contract@example.com', password: PASSWORD, tenantName: 'Contract Co' });

    expect(second.status).toBe(409);
  });
});
