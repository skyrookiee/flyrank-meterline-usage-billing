   
                                                        
  
                                                                                  
                                                                       
   

import type { FailureBody } from './meter-route-fixtures';
import {
  startFixture,
  stopFixture,
  application,
  register,
  meter,
  countEventsOf,
  fillCalls,
} from './meter-route-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('refuses a call over the allowance with the documented status, body and Retry-After', async () => {
  const free = await register('Allowance Co', 'allowance@example.com');
  await fillCalls(free.tenant.id, 1000, 2000000);

  const refused = await meter(free.accessToken, 'over-allowance');
  const body = refused.body as FailureBody;

  console.log('the answer to a call over the free allowance', body);

  expect(refused.status).toBe(402);
  expect(body.error.code).toBe('PLAN_LIMIT_EXCEEDED');
  expect(body.error.details).toMatchObject({
    dimension: 'api_call',
    used: 1000,
    limit: 1000,
    remaining: 0,
    reserved: 1,
    plan: 'free',
    upgradeAvailable: true,
    requiredPlan: 'pro',
  });
  expect(refused.headers['retry-after']).toBeUndefined();
  expect(await countEventsOf(free.tenant.id)).toBe(1000);

  const pro = await register('Exhausted Co', 'exhausted@example.com');
  await application.query('UPDATE subscriptions SET plan_code = $2 WHERE tenant_id = $1', [
    pro.tenant.id,
    'pro',
  ]);
  await fillCalls(pro.tenant.id, 50000, 1000000);

  const exhausted = await meter(pro.accessToken, 'over-allowance');
  const exhaustedBody = exhausted.body as FailureBody;

  console.log('the answer to a call over the highest allowance', exhaustedBody);

  expect(exhausted.status).toBe(429);
  expect(exhaustedBody.error.code).toBe('QUOTA_EXHAUSTED');
  expect(exhaustedBody.error.details).toMatchObject({
    dimension: 'api_call',
    used: 50000,
    limit: 50000,
    remaining: 0,
    reserved: 1,
    plan: 'pro',
    upgradeAvailable: false,
  });
  expect(Number(exhausted.headers['retry-after'])).toBeGreaterThan(0);
  expect(await countEventsOf(pro.tenant.id)).toBe(50000);
}, 300_000);
