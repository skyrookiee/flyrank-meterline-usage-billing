   
                                                                 
  
                                                                                  
                                                                       
   

import request from 'supertest';
import { PRICE } from './subscription-effects-fixtures';
import type { AnswerBody, FailureBody } from './subscription-effects-fixtures';
import {
  startFixture,
  stopFixture,
  server,
  application,
  createTenant,
  subscriptionOf,
  outcomeOf,
  deliver,
  checkoutCompleted,
  subscriptionDeleted,
  tokenFor,
} from './subscription-effects-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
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
    checkoutCompleted(eventId, 'cus_unknown_0003', 'sub_unknown_0003', 'price_somebody_else_sold', {
      tenantId,
      planCode: 'pro',
    }),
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
