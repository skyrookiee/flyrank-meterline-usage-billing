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
const ADDRESS = 'catalogue@example.com';
const TENANT_NAME = 'Catalogue Co';

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

interface CatalogueBody {
  readonly plans: readonly {
    readonly code: string;
    readonly name: string;
    readonly monthlyApiCallLimit: number;
    readonly monthlyAiTokenLimit: number;
    readonly monthlyCostBudgetNano: number;
    readonly monthlyCostBudgetUsd: string;
    readonly pricing: {
      readonly version: string;
      readonly apiCallNano: number;
      readonly freshInputTokenNano: number;
      readonly cachedInputTokenNano: number;
      readonly outputTokenNano: number;
    };
  }[];
}

interface MeterBody {
  readonly usageEvent: {
    readonly dimension: string;
    readonly quantity: number;
    readonly costNano: number;
    readonly costUsd: string;
  };
}

describe('the published plan catalogue', () => {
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

    const registered = await request(server)
      .post('/v1/auth/register')
      .send({ email: ADDRESS, password: PASSWORD, tenantName: TENANT_NAME });
    session = registered.body as SessionBody;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-PAY-03 lets a customer recompute a recorded cost from the published prices', async () => {
    const catalogue = await request(server).get('/v1/plans');
    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('Idempotency-Key', 'catalogue-0001')
      .send({ metadata: { order: 'catalogue' } });

    const plans = (catalogue.body as CatalogueBody).plans;
    const free = plans.find((plan) => plan.code === 'free');
    const body = metered.body as MeterBody;

    console.log('the published catalogue', plans);

    expect(catalogue.status).toBe(200);
    expect(metered.status).toBe(201);
    expect(free).toBeDefined();

    const recomputed = (free?.pricing.apiCallNano ?? 0) * body.usageEvent.quantity;
    expect(recomputed).toBe(body.usageEvent.costNano);
    expect(body.usageEvent.costUsd).toBe('0.002000');
    expect(body.usageEvent.dimension).toBe('api_call');
  });

  it('publishes the seeded plans and nothing about a tenant', async () => {
    const response = await request(server).get('/v1/plans');
    const body = response.body as CatalogueBody;

    console.log('the answer to the catalogue route', body);

    expect(response.status).toBe(200);
    expect(body.plans.map((plan) => plan.code)).toEqual(['free', 'pro']);
    expect(body.plans[0]).toEqual({
      code: 'free',
      name: 'Free',
      monthlyApiCallLimit: 1000,
      monthlyAiTokenLimit: 100000,
      monthlyCostBudgetNano: 500000000,
      monthlyCostBudgetUsd: '0.500000',
      pricing: {
        version: 'v1',
        apiCallNano: 2000000,
        freshInputTokenNano: 300,
        cachedInputTokenNano: 30,
        outputTokenNano: 1500,
      },
    });

    const text = response.text;
    expect(text).not.toContain(session.tenant.id);
    expect(text).not.toContain(ADDRESS);
    expect(text).not.toContain(TENANT_NAME);
  });
});
