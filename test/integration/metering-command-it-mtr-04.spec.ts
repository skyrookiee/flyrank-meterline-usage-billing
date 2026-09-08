   
                                                             
  
                                                                                  
                                                                       
   

import {
  startFixture,
  stopFixture,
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

it('IT-MTR-04 records the event in the subscription period, and totals only that period', async () => {
  const start = new Date('2026-10-10T00:00:00.000Z');
  const end = new Date('2026-11-10T00:00:00.000Z');
  const owner = await createTenant('Period Co', 'period-co-metering', 'free', 'active', start, end);

                                                                          
  await insertEvent(
    owner,
    'other-period',
    'api_call',
    1,
    2000000,
    new Date('2026-09-01T00:00:00.000Z'),
    new Date('2026-10-01T00:00:00.000Z'),
  );

  const answer = await command.execute(request(owner, 'period-key', 'fingerprint-period'));
  const body = JSON.parse(answer.body) as Record<string, Record<string, unknown>>;

  expect(body['usageEvent']?.['periodStart']).toBe(start.toISOString());
  expect(body['usageEvent']?.['periodEnd']).toBe(end.toISOString());
  expect(body['usage']?.['apiCall']).toMatchObject({ used: 1, costNano: 2000000 });
}, 120_000);
