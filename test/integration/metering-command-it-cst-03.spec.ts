   
                                                             
  
                                                                                  
                                                                       
   

import { PERIOD_START, PERIOD_END } from './metering-command-fixtures';
import {
  startFixture,
  stopFixture,
  application,
  command,
  request,
  insertEvent,
  createTenant,
} from './metering-command-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-CST-03 reports the exact sum of the events, in both dimensions', async () => {
  const owner = await createTenant('Sum Co', 'sum-co', 'free', 'active');

  await insertEvent(owner, 'tokens-1', 'ai_token', 1552, 667200, PERIOD_START, PERIOD_END);
  await insertEvent(owner, 'tokens-2', 'ai_token', 100, 30000, PERIOD_START, PERIOD_END);
  await command.execute(request(owner, 'sum-key', 'fingerprint-sum'));

  const answer = await command.execute(request(owner, 'sum-key-2', 'fingerprint-sum-2'));
  const body = JSON.parse(answer.body) as Record<string, Record<string, unknown>>;

  const rows = await application.query(
    `SELECT usage_dimension, SUM(quantity) AS quantity, SUM(cost_nano) AS cost_nano
       FROM usage_events WHERE tenant_id = $1 GROUP BY usage_dimension`,
    [owner],
  );
  const sums = new Map(
    rows.rows.map((row) => [
      String(row['usage_dimension']),
      { quantity: Number(row['quantity']), costNano: Number(row['cost_nano']) },
    ]),
  );

  expect(body['usage']?.['apiCall']).toMatchObject({
    used: sums.get('api_call')?.quantity,
    costNano: sums.get('api_call')?.costNano,
  });
  expect(body['usage']?.['aiToken']).toMatchObject({
    used: sums.get('ai_token')?.quantity,
    costNano: sums.get('ai_token')?.costNano,
  });
  expect(sums.get('ai_token')?.quantity).toBe(1652);
  expect(sums.get('ai_token')?.costNano).toBe(697200);
}, 120_000);
