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

                                                                                          
const ROUGH_START = new Date('2026-10-01T00:00:00.874Z');
const ROUGH_END = new Date('2026-11-01T00:00:00.874Z');

interface SubscriptionRow {
  readonly tenant_id: string;
  readonly plan_code: string;
  readonly status: string;
  readonly provider_customer_id: string | null;
  readonly provider_subscription_id: string | null;
  readonly current_period_start: Date;
  readonly current_period_end: Date;
  readonly cancel_at_period_end: boolean;
  readonly updated_at: Date;
}

interface AnswerBody {
  readonly received: boolean;
  readonly eventId: string;
  readonly outcome: string;
  readonly duplicate: boolean;
}

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: Record<string, unknown>;
  };
}

describe('the subscription lifecycle effects', () => {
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

  async function createTenant(
    planCode = 'free',
    periodStart: Date = PERIOD_START,
    periodEnd: Date = PERIOD_END,
  ): Promise<string> {
    sequence += 1;
    const tenant = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [`Effect Co ${sequence}`, `effect-co-${sequence}`],
    );
    const id = String(tenant.rows[0]?.['id']);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, $2, 'active', $3, $4)`,
      [id, planCode, periodStart, periodEnd],
    );
    return id;
  }

                                                                           
  async function usage(
    tenantId: string,
    count: number,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<void> {
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       SELECT $1, 'split-' || series, 'split-fingerprint-' || series, 'api_call', 'api_call', 1,
              2000000, $2, $3, null, '"{}"'::jsonb, 'internal', 'v1',
              $2::timestamptz + series * interval '1 millisecond'
       FROM generate_series(1, $4::int) AS series`,
      [tenantId, periodStart, periodEnd, count],
    );
  }

  async function subscriptionOf(tenantId: string): Promise<SubscriptionRow> {
    const answer = await application.query('SELECT * FROM subscriptions WHERE tenant_id = $1', [
      tenantId,
    ]);
    const row = answer.rows[0];
    if (row === undefined) {
      throw new Error('the subscription was not found.');
    }
    return row as unknown as SubscriptionRow;
  }

  async function outcomeOf(eventId: string): Promise<string | undefined> {
    const answer = await application.query(
      'SELECT outcome FROM provider_events WHERE provider_event_id = $1',
      [eventId],
    );
    const outcome = answer.rows[0]?.['outcome'];
    return typeof outcome === 'string' ? outcome : undefined;
  }

  async function deliver(body: string): Promise<request.Response> {
    const timestamp = Math.floor(Date.now() / 1000);
    return request(server)
      .post('/v1/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signEvent(WEBHOOK_SECRET, timestamp, body))
      .send(body);
  }

  function checkoutCompleted(
    eventId: string,
    customerId: string,
    subscriptionId: string,
    priceId: string,
    metadata: Record<string, string>,
    bounds?: { readonly start: number; readonly end: number },
  ): string {
    return JSON.stringify({
      id: eventId,
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_a1b2c3',
          customer: customerId,
          subscription: subscriptionId,
          line_items: [{ price: priceId, quantity: 1 }],
          metadata,
          ...(bounds === undefined
            ? {}
            : { current_period_start: bounds.start, current_period_end: bounds.end }),
        },
      },
    });
  }

  function subscriptionChanged(
    eventId: string,
    subscriptionId: string,
    customerId: string,
    fields: Record<string, unknown>,
  ): string {
    return JSON.stringify({
      id: eventId,
      type: 'subscription.updated',
      data: {
        object: { id: subscriptionId, customer: customerId, ...fields },
      },
    });
  }

  function subscriptionDeleted(
    eventId: string,
    subscriptionId: string,
    customerId: string,
  ): string {
    return JSON.stringify({
      id: eventId,
      type: 'subscription.deleted',
      data: { object: { id: subscriptionId, customer: customerId } },
    });
  }

  it('IT-SUB-02 activates the higher plan when the checkout completes', async () => {
    const tenantId = await createTenant();
    const eventId = 'evt_it_sub_02_activation';
    const bounds = { start: 1_760_000_000, end: 1_762_592_000 };

    const response = await deliver(
      checkoutCompleted(
        eventId,
        'cus_effect_0001',
        'sub_effect_0001',
        PRICE,
        { tenantId, planCode: 'pro' },
        bounds,
      ),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('applied');
    expect((response.body as AnswerBody).duplicate).toBe(false);

    const row = await subscriptionOf(tenantId);
    expect(row.plan_code).toBe('pro');
    expect(row.status).toBe('active');
    expect(row.provider_customer_id).toBe('cus_effect_0001');
    expect(row.provider_subscription_id).toBe('sub_effect_0001');
    expect(row.current_period_start).toEqual(new Date(bounds.start * 1000));
    expect(row.current_period_end).toEqual(new Date(bounds.end * 1000));
    expect(await outcomeOf(eventId)).toBe('applied');
  });

  it('IT-SUB-02 keeps the period when the provider states the one the row already holds', async () => {
    const tenantId = await createTenant();
    await application.query(
      'UPDATE subscriptions SET current_period_start = $2, current_period_end = $3 WHERE tenant_id = $1',
      [tenantId, ROUGH_START, ROUGH_END],
    );
    const eventId = 'evt_it_sub_02_same_period';
    const bounds = {
      start: Math.floor(ROUGH_START.getTime() / 1000),
      end: Math.floor(ROUGH_END.getTime() / 1000),
    };

    const response = await deliver(
      checkoutCompleted(
        eventId,
        'cus_effect_same_period',
        'sub_effect_same_period',
        PRICE,
        { tenantId, planCode: 'pro' },
        bounds,
      ),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('applied');

                                                                                                 
                                                                           
    const row = await subscriptionOf(tenantId);
    expect(row.plan_code).toBe('pro');
    expect(row.current_period_start).toEqual(ROUGH_START);
    expect(row.current_period_end).toEqual(ROUGH_END);
  });

  it('IT-SUB-02 synchronises the status when the subscription changes', async () => {
    const tenantId = await createTenant('pro');
    await application.query(
      'UPDATE subscriptions SET provider_subscription_id = $2 WHERE tenant_id = $1',
      [tenantId, 'sub_effect_0002'],
    );
    const eventId = 'evt_it_sub_02_update';

    const response = await deliver(
      subscriptionChanged(eventId, 'sub_effect_0002', 'cus_effect_0002', {
        status: 'past_due',
        metadata: { plan_code: 'free' },
      }),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('applied');

    const row = await subscriptionOf(tenantId);
    expect(row.plan_code).toBe('free');
    expect(row.status).toBe('past_due');
                                                               
    expect(row.current_period_start).toEqual(PERIOD_START);
    expect(row.current_period_end).toEqual(PERIOD_END);
  });

  it('IT-SUB-02 returns the tenant to the base plan when the subscription is deleted', async () => {
    const tenantId = await createTenant('pro');
    await application.query(
      'UPDATE subscriptions SET provider_subscription_id = $2, provider_customer_id = $3 WHERE tenant_id = $1',
      [tenantId, 'sub_effect_0003', 'cus_effect_0003'],
    );
    const eventId = 'evt_it_sub_02_deletion';

    const response = await deliver(
      subscriptionDeleted(eventId, 'sub_effect_0003', 'cus_effect_0003'),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('applied');

    const row = await subscriptionOf(tenantId);
    expect(row.plan_code).toBe('free');
    expect(row.status).toBe('canceled');
                                                                           
    expect(row.provider_subscription_id).toBe('sub_effect_0003');
    expect(row.provider_customer_id).toBe('cus_effect_0003');
  });

  it('IT-SUB-07 records the plan change and splits the period allowance', async () => {
                                                                                              
                                                              
    const now = new Date();
    const periodStart = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
    const periodEnd = new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000);
    const tenantId = await createTenant('free', periodStart, periodEnd);
    await application.query(
      'UPDATE subscriptions SET provider_subscription_id = $2 WHERE tenant_id = $1',
      [tenantId, 'sub_effect_0007'],
    );

    const response = await deliver(
      subscriptionChanged('evt_it_sub_07_change', 'sub_effect_0007', 'cus_effect_0007', {
        metadata: { plan_code: 'pro' },
      }),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('applied');

    const changes = await application.query(
      'SELECT * FROM plan_changes WHERE tenant_id = $1 ORDER BY recorded_at',
      [tenantId],
    );

    console.log('the recorded plan change', changes.rows[0]);

    expect(changes.rows).toHaveLength(1);
    expect(changes.rows[0]?.['tenant_id']).toBe(tenantId);
    expect(changes.rows[0]?.['plan_from']).toBe('free');
    expect(changes.rows[0]?.['plan_to']).toBe('pro');
    expect(changes.rows[0]?.['period_start']).toEqual(periodStart);
    expect(changes.rows[0]?.['period_end']).toEqual(periodEnd);

                                                                                      
                                                                                             
                       
    const report = await request(server)
      .get('/v1/usage')
      .set('Authorization', `Bearer ${tokenFor(tenantId)}`);
    const limit = (
      report.body as { readonly dimensions: { readonly apiCall: { readonly limit: number } } }
    ).dimensions.apiCall.limit;

    console.log('the allowance of the period after the change', limit);

    expect(report.status).toBe(200);
    expect(limit).toBeGreaterThan(1000);
    expect(limit).toBeLessThan(50000);

                                                                                           
                                                                                         
    await usage(tenantId, 40000, periodStart, periodEnd);

    const refused = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${tokenFor(tenantId)}`)
      .set('Idempotency-Key', 'split-refused')
      .send({});
    const body = refused.body as { readonly error: { readonly code: string } };

    console.log('the answer to the call beyond the split allowance', body);

    expect(refused.status).toBe(402);
    expect(body.error.code).toBe('PLAN_LIMIT_EXCEEDED');
  });

  it('IT-SUB-04 changes nothing when the event is of a type the service does not act on', async () => {
    const tenantId = await createTenant();
    const before = await subscriptionOf(tenantId);
    const eventId = 'evt_it_sub_04_unhandled';

    const response = await deliver(
      JSON.stringify({ id: eventId, type: 'invoice.payment_succeeded' }),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('ignored');
    expect(await subscriptionOf(tenantId)).toEqual(before);
  });

  it('IT-SUB-04 changes nothing for an event that names no known tenant', async () => {
    const tenantId = await createTenant();
    const before = await subscriptionOf(tenantId);
    const eventId = 'evt_it_sub_04_unknown_tenant';

    const response = await deliver(
      checkoutCompleted(eventId, 'cus_unknown_0001', 'sub_unknown_0001', PRICE, { tenantId }),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('ignored');
    expect(await subscriptionOf(tenantId)).toEqual(before);
    expect(await outcomeOf(eventId)).toBe('ignored');
  });

  it('IT-SUB-04 does not let a payload field the service did not write choose the tenant', async () => {
    const tenantId = await createTenant();
    const before = await subscriptionOf(tenantId);
    const eventId = 'evt_it_sub_04_foreign_tenant';

    const response = await deliver(
      JSON.stringify({
        id: eventId,
        type: 'checkout.session.completed',
        data: {
          object: {
            customer: 'cus_unknown_0002',
            subscription: 'sub_unknown_0002',
            line_items: [{ price: PRICE, quantity: 1 }],
            client_reference_id: tenantId,
            metadata: { tenant: tenantId },
          },
        },
      }),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('ignored');
    expect(await subscriptionOf(tenantId)).toEqual(before);
  });

  it('IT-SUB-04 does not trust a tenant identifier the service did not write as a pair', async () => {
    const tenantId = await createTenant();
    const before = await subscriptionOf(tenantId);
    const eventId = 'evt_it_sub_04_lone_tenant';

    const response = await deliver(
      JSON.stringify({
        id: eventId,
        type: 'checkout.session.completed',
        data: {
          object: {
            customer: 'cus_unknown_0004',
            subscription: 'sub_unknown_0004',
            line_items: [{ price: PRICE, quantity: 1 }],
            metadata: { tenantId },
          },
        },
      }),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('ignored');
    expect(await subscriptionOf(tenantId)).toEqual(before);
  });

  it('IT-SUB-04 changes nothing when the provider customer identifier names two tenants', async () => {
    const first = await createTenant();
    const second = await createTenant();
    await application.query(
      'UPDATE subscriptions SET provider_customer_id = $2 WHERE tenant_id = $1 OR tenant_id = $3',
      [first, 'cus_shared_0001', second],
    );
    const firstBefore = await subscriptionOf(first);
    const secondBefore = await subscriptionOf(second);
    const eventId = 'evt_it_sub_04_shared_customer';

    const response = await deliver(
      checkoutCompleted(eventId, 'cus_shared_0001', 'sub_shared_0001', PRICE, {
        tenantId: first,
        planCode: 'pro',
      }),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('ignored');
    expect(await subscriptionOf(first)).toEqual(firstBefore);
    expect(await subscriptionOf(second)).toEqual(secondBefore);
  });

  it('IT-SUB-04 leaves the row alone when an ordinary request is made', async () => {
    const tenantId = await createTenant('pro');
    await application.query(
      'UPDATE subscriptions SET provider_subscription_id = $2 WHERE tenant_id = $1',
      [tenantId, 'sub_effect_0006'],
    );
    const before = await subscriptionOf(tenantId);
    const token = tokenFor(tenantId);

    await request(server).get('/v1/plans');
    await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`);
    await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'effect-ordinary-1')
      .send({});

    expect(await subscriptionOf(tenantId)).toEqual(before);
  });

  it('IT-SUB-04 changes nothing for an event carrying a price the operator did not configure', async () => {
    const tenantId = await createTenant();
    const before = await subscriptionOf(tenantId);
    const eventId = 'evt_it_sub_04_unknown_price';

    const response = await deliver(
      checkoutCompleted(
        eventId,
        'cus_unknown_0003',
        'sub_unknown_0003',
        'price_somebody_else_sold',
        { tenantId, planCode: 'pro' },
      ),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('ignored');
    expect(await subscriptionOf(tenantId)).toEqual(before);
    expect(await outcomeOf(eventId)).toBe('ignored');
  });

  it('IT-SUB-04 changes nothing for an event that would break the period rule', async () => {
    const tenantId = await createTenant();
    await application.query(
      'UPDATE subscriptions SET provider_customer_id = $2 WHERE tenant_id = $1',
      [tenantId, 'cus_effect_0004'],
    );
    const before = await subscriptionOf(tenantId);
    const eventId = 'evt_it_sub_04_invalid_period';

    const response = await deliver(
      checkoutCompleted(
        eventId,
        'cus_effect_0004',
        'sub_effect_0004',
        PRICE,
        { tenantId, planCode: 'pro' },
        { start: 1_762_592_000, end: 1_760_000_000 },
      ),
    );

    expect(response.status).toBe(200);
    expect((response.body as AnswerBody).outcome).toBe('ignored');
    expect(await subscriptionOf(tenantId)).toEqual(before);
  });

  it('IT-SUB-04 refuses a cancelled tenant at the billable endpoint and keeps its key usable', async () => {
    const tenantId = await createTenant('pro');
    await application.query(
      'UPDATE subscriptions SET provider_subscription_id = $2, provider_customer_id = $3 WHERE tenant_id = $1',
      [tenantId, 'sub_effect_0005', 'cus_effect_0005'],
    );
    await deliver(
      subscriptionDeleted('evt_it_sub_04_cancelled', 'sub_effect_0005', 'cus_effect_0005'),
    );

    const token = tokenFor(tenantId);
    const refused = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'effect-refused-1')
      .send({});

    expect(refused.status).toBe(402);
    const failure = refused.body as FailureBody;
    expect(failure.error.code).toBe('PLAN_INACTIVE');
    expect(failure.error.details?.['status']).toBe('canceled');
    expect(failure.error.details?.['plan']).toBe('free');

    const events = await application.query(
      'SELECT count(*) AS count FROM usage_events WHERE tenant_id = $1',
      [tenantId],
    );
    expect(Number(events.rows[0]?.['count'])).toBe(0);

                                                                                        
    await application.query("UPDATE subscriptions SET status = 'active' WHERE tenant_id = $1", [
      tenantId,
    ]);
    const recovered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'effect-refused-1')
      .send({});

    expect(recovered.status).toBe(201);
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
