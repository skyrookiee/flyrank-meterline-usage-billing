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

                                               
const FREE_CALLS = 1000;
                                              
const PRO_CALLS = 50_000;
                                          
const FREE_TOKENS = 100_000;
                                         
const PRO_TOKENS = 5_000_000;
                                                
const FREE_BUDGET = 500_000_000;
                                               
const PRO_BUDGET = 2_000_000_000;

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

interface ReportBody {
  readonly plan: { readonly code: string; readonly name: string };
  readonly dimensions: {
    readonly apiCall: { readonly limit: number };
    readonly aiToken: { readonly limit: number };
  };
  readonly aiCostBudget: { readonly limitNano: number };
}

interface SubscriptionRow {
  readonly plan_code: string;
  readonly status: string;
}

describe('the subscription lifecycle, end to end', () => {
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

  async function reportOf(token: string): Promise<ReportBody> {
    const response = await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(200);
    return response.body as ReportBody;
  }

  async function subscriptionOf(tenantId: string): Promise<SubscriptionRow> {
    const answer = await application.query(
      'SELECT plan_code, status FROM subscriptions WHERE tenant_id = $1',
      [tenantId],
    );
    return answer.rows[0] as unknown as SubscriptionRow;
  }

  async function deliver(body: string): Promise<request.Response> {
    const timestamp = Math.floor(Date.now() / 1000);
    return request(server)
      .post('/v1/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signEvent(WEBHOOK_SECRET, timestamp, body))
      .send(body);
  }

  it('E2E-PAY-06 activates the higher plan when the payment completes', async () => {
    const session = await register('Payment Co');
    const before = await reportOf(session.accessToken);

    expect(before.plan.code).toBe('free');
    expect(before.dimensions.apiCall.limit).toBe(FREE_CALLS);
    expect(before.dimensions.aiToken.limit).toBe(FREE_TOKENS);
    expect(before.aiCostBudget.limitNano).toBe(FREE_BUDGET);

    const response = await deliver(
      JSON.stringify({
        id: 'evt_e2e_pay_06',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_e2e_0001',
            customer: 'cus_e2e_0001',
            subscription: 'sub_e2e_0001',
            line_items: [{ price: PRICE, quantity: 1 }],
            metadata: { tenantId: session.tenant.id, planCode: 'pro' },
          },
        },
      }),
    );

    expect(response.status).toBe(200);
    expect((response.body as { readonly outcome: string }).outcome).toBe('applied');

    const subscription = await subscriptionOf(session.tenant.id);
    expect(subscription.plan_code).toBe('pro');
    expect(subscription.status).toBe('active');

    const after = await reportOf(session.accessToken);
    expect(after.plan.code).toBe('pro');
    expect(after.dimensions.apiCall.limit).toBe(PRO_CALLS);
    expect(after.dimensions.aiToken.limit).toBe(PRO_TOKENS);
    expect(after.aiCostBudget.limitNano).toBe(PRO_BUDGET);
  });

  it('E2E-PAY-10 answers the next request against the allowance the plan change left', async () => {
    const session = await register('Split Co');
    const before = await reportOf(session.accessToken);

    expect(before.plan.code).toBe('free');
    expect(before.dimensions.apiCall.limit).toBe(FREE_CALLS);

                                                                                         
                                                                                           
                     
    const now = new Date();
    await application.query(
      `UPDATE subscriptions
          SET provider_subscription_id = $2,
              provider_customer_id = $3,
              current_period_start = $4,
              current_period_end = $5
        WHERE tenant_id = $1`,
      [
        session.tenant.id,
        'sub_e2e_0010',
        'cus_e2e_0010',
        new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000),
        new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000),
      ],
    );

    const response = await deliver(
      JSON.stringify({
        id: 'evt_e2e_pay_10',
        type: 'subscription.updated',
        data: {
          object: {
            id: 'sub_e2e_0010',
            customer: 'cus_e2e_0010',
            metadata: { plan_code: 'pro' },
          },
        },
      }),
    );

    expect(response.status).toBe(200);
    expect((response.body as { readonly outcome: string }).outcome).toBe('applied');

    const subscription = await subscriptionOf(session.tenant.id);
    expect(subscription.plan_code).toBe('pro');

                                                                                            
                                           
    const after = await reportOf(session.accessToken);

    console.log('the report after the plan change', after);

    expect(after.plan.code).toBe('pro');
    expect(after.dimensions.apiCall.limit).toBeGreaterThan(FREE_CALLS);
    expect(after.dimensions.apiCall.limit).toBeLessThan(PRO_CALLS);
    expect(after.dimensions.aiToken.limit).toBeGreaterThan(FREE_TOKENS);
    expect(after.dimensions.aiToken.limit).toBeLessThan(PRO_TOKENS);
  });

  it('E2E-PAY-07 returns the customer to the base plan when the subscription is deleted', async () => {
    const session = await register('Cancellation Co');

    await deliver(
      JSON.stringify({
        id: 'evt_e2e_pay_07_upgrade',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_e2e_0002',
            customer: 'cus_e2e_0002',
            subscription: 'sub_e2e_0002',
            line_items: [{ price: PRICE, quantity: 1 }],
            metadata: { tenantId: session.tenant.id, planCode: 'pro' },
          },
        },
      }),
    );

    const upgraded = await reportOf(session.accessToken);
    expect(upgraded.plan.code).toBe('pro');

    const response = await deliver(
      JSON.stringify({
        id: 'evt_e2e_pay_07_deletion',
        type: 'subscription.deleted',
        data: {
          object: { id: 'sub_e2e_0002', customer: 'cus_e2e_0002' },
        },
      }),
    );

    expect(response.status).toBe(200);
    expect((response.body as { readonly outcome: string }).outcome).toBe('applied');

    const subscription = await subscriptionOf(session.tenant.id);
    expect(subscription.plan_code).toBe('free');
    expect(subscription.status).toBe('canceled');

    const after = await reportOf(session.accessToken);
    expect(after.plan.code).toBe('free');

                                                                                           
                                                                                               
                                                                          
    expect(after.dimensions.apiCall.limit).toBeGreaterThanOrEqual(FREE_CALLS);
    expect(after.dimensions.apiCall.limit).toBeLessThan(PRO_CALLS);
    expect(after.dimensions.aiToken.limit).toBeGreaterThanOrEqual(FREE_TOKENS);
    expect(after.dimensions.aiToken.limit).toBeLessThan(PRO_TOKENS);
    expect(after.aiCostBudget.limitNano).toBe(FREE_BUDGET);
  });
});
