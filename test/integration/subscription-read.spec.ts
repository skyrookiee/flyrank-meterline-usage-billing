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
import { signEvent, WEBHOOK_SECRET } from '../helpers/signed-event';

   
                                                               
  
                                                                                                  
                                                                                               
                                                                                       
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PRICE = 'price_local_plan_pro';
const LIFETIME = 86_400;

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

interface SubscriptionBody {
  readonly planCode: string;
  readonly status: string;
  readonly currentPeriodStart: string;
  readonly currentPeriodEnd: string;
  readonly cancelAtPeriodEnd: boolean;
  readonly providerCustomerId?: string;
  readonly providerSubscriptionId?: string;
}

describe('the subscription mirror read', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let sequence = 0;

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

  async function createTenant(planCode = 'free'): Promise<string> {
    sequence += 1;
    const tenant = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [`Mirror Co ${sequence}`, `mirror-co-${sequence}`],
    );
    const id = String(tenant.rows[0]?.['id']);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, $2, 'active', $3, $4)`,
      [id, planCode, PERIOD_START, PERIOD_END],
    );
    return id;
  }

  async function rowOf(tenantId: string): Promise<Record<string, unknown> | undefined> {
    const answer = await application.query('SELECT * FROM subscriptions WHERE tenant_id = $1', [
      tenantId,
    ]);
    return answer.rows[0];
  }

                                
  async function readOf(tenantId: string): Promise<SubscriptionBody> {
    const response = await request(server)
      .get('/v1/billing/subscription')
      .set('Authorization', `Bearer ${tokenFor(tenantId)}`);
    expect(response.status).toBe(200);
    return response.body as SubscriptionBody;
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

  it('IT-SUB-05 answers with the caller own row', async () => {
    const tenantId = await createTenant('pro');

    const body = await readOf(tenantId);

    expect(body.planCode).toBe('pro');
    expect(body.status).toBe('active');
    expect(body.currentPeriodStart).toBe(PERIOD_START.toISOString());
    expect(body.currentPeriodEnd).toBe(PERIOD_END.toISOString());
    expect(body.cancelAtPeriodEnd).toBe(false);
  });

  it('IT-SUB-05 leaves the provider identifiers out until the provider issues them', async () => {
    const tenantId = await createTenant();

    const body = await readOf(tenantId);

    expect(body).not.toHaveProperty('providerSubscriptionId');
    expect(body).not.toHaveProperty('providerCustomerId');
  });

  it('IT-SUB-05 carries the provider identifiers once the row holds them', async () => {
    const tenantId = await createTenant();

    await application.query(
      'UPDATE subscriptions SET provider_customer_id = $2, provider_subscription_id = $3 WHERE tenant_id = $1',
      [tenantId, 'cus_mirror_0001', 'sub_mirror_0001'],
    );

    const body = await readOf(tenantId);

    expect(body.providerCustomerId).toBe('cus_mirror_0001');
    expect(body.providerSubscriptionId).toBe('sub_mirror_0001');
  });

  it('IT-SUB-05 does not reach another tenant own row', async () => {
    const mine = await createTenant('pro');
    const theirs = await createTenant('free');
    await application.query(
      'UPDATE subscriptions SET provider_customer_id = $2 WHERE tenant_id = $1',
      [theirs, 'cus_mirror_theirs'],
    );

    const body = await readOf(mine);

    expect(body.planCode).toBe('pro');
    expect(body.providerCustomerId).toBeUndefined();
  });

  it('IT-SUB-05 writes nothing', async () => {
    const tenantId = await createTenant('pro');
    const before = await rowOf(tenantId);
    const events = await application.query('SELECT count(*) AS count FROM usage_events');
    const countBefore = Number(events.rows[0]?.['count']);

    await readOf(tenantId);

    expect(await rowOf(tenantId)).toEqual(before);
    const after = await application.query('SELECT count(*) AS count FROM usage_events');
    expect(Number(after.rows[0]?.['count'])).toBe(countBefore);
  });

  it('IT-SUB-05 reads back what a verified event changed', async () => {
    const tenantId = await createTenant();

    await deliver(
      JSON.stringify({
        id: 'evt_it_sub_05',
        type: 'checkout.session.completed',
        data: {
          object: {
            customer: 'cus_mirror_0002',
            subscription: 'sub_mirror_0002',
            line_items: [{ price: PRICE, quantity: 1 }],
            metadata: { tenantId, planCode: 'pro' },
          },
        },
      }),
    );

    const body = await readOf(tenantId);

    expect(body.planCode).toBe('pro');
    expect(body.status).toBe('active');
    expect(body.providerCustomerId).toBe('cus_mirror_0002');
    expect(body.providerSubscriptionId).toBe('sub_mirror_0002');
  });

  it('IT-SUB-05 refuses a call that carries no credential', async () => {
    const response = await request(server).get('/v1/billing/subscription');

    expect(response.status).toBe(401);
    expect((response.body as { readonly error: { readonly code: string } }).error.code).toBe(
      'UNAUTHORIZED',
    );
  });
});

                                                                        
function tokenFor(tenantId: string): string {
  const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, { now: () => new Date() }).issue(
    '11111111-1111-4111-8111-111111111111',
    tenantId,
    'owner',
  );
  return issued.token;
}
