   
                                                         
  
                                                                                  
                                                                       
   

import {
  startFixture,
  stopFixture,
  report,
  job,
  storedRows,
  summedRows,
  tenant,
  events,
} from './usage-rollup-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-RPT-04 keeps a cost that is not a whole cent exact on both sides', async () => {
  const owner = await tenant('Rollup Exact');
  await events(owner, 'rollup-exact', [
    { dimension: 'ai_token', quantity: 7, costNano: 1_234_567 },
    { dimension: 'ai_token', quantity: 3, costNano: 987_654 },
  ]);

  await job.body();

  const body = await report.report(owner, {});
  const stored = await storedRows(owner);
  const summed = await summedRows(owner);

  expect(body.dimensions.aiToken.costNano).toBe(2_222_221);
  expect(stored[0]?.costNano).toBe(2_222_221);
  expect(summed.aiToken.costNano).toBe(2_222_221);
  expect(body.totals.costNano).toBe(2_222_221);
  expect(body.dimensions.aiToken.costUsd).toBe('0.002222');
});
