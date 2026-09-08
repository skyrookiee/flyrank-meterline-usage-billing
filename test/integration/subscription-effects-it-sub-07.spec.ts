   
                                                                 
  
                                                                                  
                                                                       
   

import request from 'supertest';
import type { AnswerBody } from './subscription-effects-fixtures';
import {
  startFixture,
  stopFixture,
  server,
  application,
  createTenant,
  usage,
  deliver,
  subscriptionChanged,
  tokenFor,
} from './subscription-effects-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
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
