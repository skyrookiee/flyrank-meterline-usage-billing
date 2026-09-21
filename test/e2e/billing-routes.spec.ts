import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { PaymentDouble } from '../helpers/payment-double';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                      
  
                                                                                         
                                                                                
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PASSWORD = 'correct horse battery staple';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

describe('the billing routes', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let session: SessionBody;
  let provider: PaymentDouble;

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
        PAYMENT_PROVIDER: 'standin',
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

    provider = new PaymentDouble();
    provider.install();

    session = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'billing@example.com', password: PASSWORD, tenantName: 'Billing Co' })
    ).body as SessionBody;
  }, 600_000);

  afterAll(async () => {
    provider?.restore();
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('INV-03 reads the subscription the mirror holds', async () => {
    const answer = await request(server)
      .get('/v1/billing/subscription')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as { planCode: string; status: string };

    console.log('the subscription', body);

    expect(answer.status).toBe(200);
    expect(body.planCode).toBe('free');
    expect(body.status).toBe('active');
  });

  it('INV-03 opens the provider own portal for a subscription the provider knows', async () => {
    await application.query(
      `UPDATE subscriptions SET provider_customer_id = 'cus_meterline_double_0001',
              provider_subscription_id = 'sub_meterline_double_0001'
        WHERE tenant_id = $1`,
      [session.tenant.id],
    );

    const answer = await request(server)
      .post('/v1/billing/portal')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as { url: string };

    console.log('the portal', body);

    expect(answer.status).toBe(200);
    expect(body.url).toEqual(expect.any(String));
  });

  it('INV-03 ends the subscription with its period and not at once', async () => {
    const answer = await request(server)
      .post('/v1/billing/subscription/cancel')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as { cancelAtPeriodEnd: boolean; currentPeriodEnd: string };

    console.log('the cancellation', body);

    expect(answer.status).toBe(200);
    expect(body.cancelAtPeriodEnd).toBe(true);
    expect(body.currentPeriodEnd).toEqual(expect.any(String));
  });

  it('INV-03 refuses a cancellation when the provider has no subscription', async () => {
    const other = (
      await request(server).post('/v1/auth/register').send({
        email: 'billing-two@example.com',
        password: PASSWORD,
        tenantName: 'Billing Two Co',
      })
    ).body as SessionBody;

    const answer = await request(server)
      .post('/v1/billing/subscription/cancel')
      .set('Authorization', `Bearer ${other.accessToken}`);

    console.log('the answer of a subscription that was never bought', answer.status);

    expect(answer.status).toBe(400);
  });
});
