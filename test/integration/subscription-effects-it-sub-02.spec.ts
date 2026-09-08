   
                                                                 
  
                                                                                  
                                                                       
   

import {
  PRICE,
  PERIOD_START,
  PERIOD_END,
  ROUGH_START,
  ROUGH_END,
} from './subscription-effects-fixtures';
import type { AnswerBody } from './subscription-effects-fixtures';
import {
  startFixture,
  stopFixture,
  application,
  createTenant,
  subscriptionOf,
  outcomeOf,
  deliver,
  checkoutCompleted,
  subscriptionChanged,
  subscriptionDeleted,
} from './subscription-effects-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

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
