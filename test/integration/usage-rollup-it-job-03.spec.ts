   
                                                         
  
                                                                                  
                                                                       
   

import { startFixture, stopFixture, job, storedRows, tenant, events } from './usage-rollup-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-JOB-03 leaves one row per tenant, period and dimension, and updates it after new events', async () => {
  const owner = await tenant('Rollup Idempotent');
  await events(owner, 'rollup-idempotent', [
    { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
  ]);

  await job.body();
  const first = await storedRows(owner);

  await job.body();
  const second = await storedRows(owner);

  expect(second).toHaveLength(1);
  expect(second[0]?.quantity).toBe(first[0]?.quantity);
  expect(second[0]?.costNano).toBe(first[0]?.costNano);

  await events(owner, 'rollup-idempotent-later', [
    { dimension: 'api_call', quantity: 2, costNano: 4_000_000 },
  ]);
  await job.body();
  const third = await storedRows(owner);

  expect(third).toHaveLength(1);
  expect(third[0]?.quantity).toBe(3);
  expect(third[0]?.costNano).toBe(6_000_000);
});

it('IT-JOB-03 refreshes the moment of computation when it runs again', async () => {
  const owner = await tenant('Rollup Computed');
  await events(owner, 'rollup-computed', [
    { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
  ]);

  await job.body();
  const first = await storedRows(owner);
  await new Promise((resolve) => setTimeout(resolve, 10));

  await job.body();
  const second = await storedRows(owner);

  expect(second[0]?.computedAt.getTime()).toBeGreaterThan(first[0]?.computedAt.getTime() ?? 0);
});
