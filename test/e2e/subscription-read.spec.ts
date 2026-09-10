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
import { signEvent, WEBHOOK_SECRET } from '../helpers/signed-event';

   
                                                          
  
                                                                                               
                                                                                           
                                                       
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PRICE = 'price_local_plan_pro';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

interface SubscriptionBody {
  readonly planCode: string;
  readonly status: string;
  readonly currentPeriodStart: string;
  readonly currentPeriodEnd: string;
  readonly cancelAtPeriodEnd: boolean;
  readonly providerCustomerId?: string;
  readonly providerSubscriptionId?: string;
}

describe('the subscription mirror read, end to end', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 8,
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
        STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
        STRIPE_PLAN_PRICE_ID_PRO: PRICE,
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

  async function register(name: string): Promise<SessionBody> {
    const response = await request(server)
      .post('/v1/auth/register')
      .send({
        email: `${name.toLowerCase().replaceAll(' ', '-')}-${Date.now()}@example.com`,
        password: 'correct horse battery staple',
        tenantName: name,
      });
    expect(response.status).toBe(201);
    return response.body as SessionBody;
  }

  async function deliver(body: string): Promise<void> {
    const timestamp = Math.floor(Date.now() / 1000);
    const response = await request(server)
      .post('/v1/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signEvent(WEBHOOK_SECRET, timestamp, body))
      .send(body);
    expect(response.status).toBe(200);
  }

  it('E2E-PAY-11 tells a paying customer the plan they hold', async () => {
    const session = await register('Mirror Reader Co');

    await deliver(
      JSON.stringify({
        id: 'evt_e2e_pay_11',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_e2e_0011',
            customer: 'cus_e2e_0011',
            subscription: 'sub_e2e_0011',
            line_items: [{ price: PRICE, quantity: 1 }],
            metadata: { tenantId: session.tenant.id, planCode: 'pro' },
          },
        },
      }),
    );

    const response = await request(server)
      .get('/v1/billing/subscription')
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(response.status).toBe(200);
    const body = response.body as SubscriptionBody;
    expect(body.planCode).toBe('pro');
    expect(body.status).toBe('active');
    expect(body.providerCustomerId).toBe('cus_e2e_0011');
    expect(body.providerSubscriptionId).toBe('sub_e2e_0011');
    expect(typeof body.currentPeriodStart).toBe('string');
    expect(typeof body.currentPeriodEnd).toBe('string');
    expect(body.cancelAtPeriodEnd).toBe(false);
  });

  it('E2E-PAY-11 refuses a call that carries no credential', async () => {
    const response = await request(server).get('/v1/billing/subscription');

    expect(response.status).toBe(401);
    const failure = response.body as {
      readonly error: { readonly code: string; readonly requestId: string };
    };
    expect(failure.error.code).toBe('UNAUTHORIZED');
    expect(typeof failure.error.requestId).toBe('string');
  });
});
