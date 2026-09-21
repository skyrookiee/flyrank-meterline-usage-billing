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
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PRICE_ID = 'price_local_plan_pro';

const PASSWORD = 'correct horse battery staple';
const ADDRESS = 'buyer@example.com';
const TENANT_NAME = 'Buyer Co';

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
  readonly subscription: { readonly planCode: string; readonly status: string };
}

interface CheckoutBody {
  readonly sessionId: string;
  readonly checkoutUrl: string;
  readonly planCode: string;
}

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: unknown;
  };
}

describe('the checkout route', () => {
  let checkouts = 0;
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
        STRIPE_PLAN_PRICE_ID_PRO: PRICE_ID,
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
    provider?.restore();
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  beforeEach(() => {
    provider = new PaymentDouble();
    provider.install();
  });

  afterEach(() => {
    provider.restore();
  });

  it('E2E-PAY-01 opens a session bound to the calling tenant and grants nothing', async () => {
    const before = await subscriptionRow(session.tenant.id);

    const response = await checkout('pro');
    const body = response.body as CheckoutBody;

    console.log('the answer to the checkout', body);

    expect(response.status).toBe(201);
    expect(body.sessionId).toBe('cs_meterline_double_0001');
    expect(body.checkoutUrl).toBe(
      'https://checkout.meterline.local/session/cs_meterline_double_0001',
    );
    expect(body.planCode).toBe('pro');

    expect(provider.calls).toBe(1);
    const request = provider.lastRequest;
    expect(request?.body['line_items']).toEqual([{ price: PRICE_ID, quantity: 1 }]);
    expect(request?.body['success_url']).toBe('http://localhost:3200/billing/success');
    expect(request?.body['cancel_url']).toBe('http://localhost:3200/billing/cancel');
    expect(request?.body['metadata']).toEqual({ tenantId: session.tenant.id, planCode: 'pro' });

    const after = await subscriptionRow(session.tenant.id);
    expect(after.plan_code).toBe(before.plan_code);
    expect(after.status).toBe(before.status);
    expect(after.current_period_start).toEqual(before.current_period_start);
    expect(after.current_period_end).toEqual(before.current_period_end);
    expect(after.provider_customer_id).toBe('cus_meterline_double_0001');
    expect(session.subscription.planCode).toBe('free');
  });

  it('E2E-PAY-02 refuses a plan the service may not sell and makes no provider request', async () => {
    const before = await subscriptionRow(session.tenant.id);

    const response = await checkout('no-such-plan');
    const body = response.body as FailureBody;

    console.log('the answer to the unsellable plan', body);

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('INVALID_PLAN');
    expect(provider.calls).toBe(0);
    expect(await subscriptionRow(session.tenant.id)).toEqual(before);
  });

  it('refuses the base plan and a plan that is not offered, in the same shape', async () => {
    const bodies: string[] = [];

    for (const planCode of ['free', 'no-such-plan']) {
      const response = await checkout(planCode);
      const body = response.body as FailureBody;

      expect(response.status).toBe(400);
      expect(body.error.code).toBe('INVALID_PLAN');
      bodies.push(JSON.stringify({ ...body.error, requestId: '' }));
    }

    expect(bodies[0]).toBe(bodies[1]);
    expect(provider.calls).toBe(0);
  });

  it('refuses a request with no token and makes no provider request', async () => {
    const response = await request(server)
      .post('/v1/billing/checkout')
      .set('Idempotency-Key', 'checkout-no-token')
      .send({ planCode: 'pro' });

    const body = response.body as FailureBody;

    console.log('the answer to the checkout with no token', body);

    expect(response.status).toBe(401);
    expect(body.error.code).toBe('UNAUTHORIZED');
    expect(provider.calls).toBe(0);
  });

  it('answers a provider failure with the payment category and changes nothing', async () => {
    const before = await subscriptionRow(session.tenant.id);
    provider.failWith({ kind: 'status', status: 500 });

    const response = await checkout('pro');
    const body = response.body as FailureBody;

    console.log('the answer to the failed checkout', body);

    expect(response.status).toBe(502);
    expect(body.error.code).toBe('PAYMENT_PROVIDER_ERROR');
    expect(response.text).not.toContain('cs_meterline_double_0001');
    expect(response.text).not.toContain('checkout.meterline.local');
    expect(await subscriptionRow(session.tenant.id)).toEqual(before);
  });

  it('opens no second session for a retry of the same request', async () => {
    const first = await checkout('pro', 'checkout-retry-0001');
    const second = await checkout('pro', 'checkout-retry-0001');

    console.log('the first checkout', first.body, 'the retry', second.body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect((first.body as { sessionId: string }).sessionId).toBe(
      (second.body as { sessionId: string }).sessionId,
    );
    expect((second.body as { replayed: boolean }).replayed).toBe(true);
    expect(provider.calls).toBe(1);
  });

  it('refuses a key that was used for a different request', async () => {
    await checkout('pro', 'checkout-conflict-0001');

    const other = await request(server)
      .post('/v1/billing/checkout')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('Idempotency-Key', 'checkout-conflict-0001')
      .send({ planCode: 'pro', metadata: { different: true } });

    console.log('the answer to the conflicted key', other.body);

    expect(other.status).toBe(400);
  });

                                                                   
  function checkout(planCode: string, key?: string): request.Test {
    checkouts += 1;
    return request(server)
      .post('/v1/billing/checkout')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('Idempotency-Key', key ?? `checkout-${planCode}-${checkouts}`)
      .send({ planCode });
  }

                                                                  
  async function subscriptionRow(
    tenantId: string,
  ): Promise<Record<string, unknown> & { plan_code: string; status: string }> {
    const answer = await application.query(
      `SELECT plan_code, status, current_period_start, current_period_end, cancel_at_period_end,
              provider_customer_id, provider_subscription_id
         FROM subscriptions WHERE tenant_id = $1`,
      [tenantId],
    );
    const row = answer.rows[0];
    if (row === undefined) {
      throw new Error('the subscription row was not found.');
    }
    return row as Record<string, unknown> & { plan_code: string; status: string };
  }
});
