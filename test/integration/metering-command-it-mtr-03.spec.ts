   
                                                             
  
                                                                                  
                                                                       
   

import { ServiceError } from '../../src/errors/service-error';
import { PERIOD_START, PERIOD_END } from './metering-command-fixtures';
import {
  startFixture,
  stopFixture,
  command,
  request,
  eventsOf,
  committedCalls,
  createTenant,
  failureOf,
} from './metering-command-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-MTR-03 meters a request once, replays the second, and refuses a reused key', async () => {
  const owner = await createTenant('Once Co', 'once-co', 'free', 'active');

  const first = await command.execute(request(owner, 'order-9f2c', 'fingerprint-one'));

  expect(first.status).toBe(201);
  expect(first.replayed).toBe(false);
  const body = JSON.parse(first.body) as Record<string, Record<string, unknown>>;
  expect(body['usageEvent']?.['dimension']).toBe('api_call');
  expect(body['usageEvent']?.['quantity']).toBe(1);
  expect(body['usageEvent']?.['costNano']).toBe(2000000);
  expect(body['usageEvent']?.['costUsd']).toBe('0.002000');
  expect(body['usageEvent']?.['idempotencyKey']).toBe('order-9f2c');
  expect(body['usageEvent']?.['periodStart']).toBe(PERIOD_START.toISOString());
  expect(body['usageEvent']?.['periodEnd']).toBe(PERIOD_END.toISOString());
  expect(body['usage']?.['apiCall']).toEqual({
    used: 1,
    limit: 1000,
    remaining: 999,
    costNano: 2000000,
    costUsd: '0.002000',
  });
  expect(body['usage']?.['aiToken']).toEqual({
    used: 0,
    limit: 100000,
    remaining: 100000,
    costNano: 0,
    costUsd: '0.000000',
  });

  const events = await eventsOf(owner);
  expect(events).toHaveLength(1);

  const second = await command.execute(request(owner, 'order-9f2c', 'fingerprint-one'));

  expect(second.status).toBe(201);
  expect(second.replayed).toBe(true);
  expect(second.body).toBe(first.body);
  expect(await eventsOf(owner)).toHaveLength(1);

  const conflict = await failureOf(() =>
    command.execute(request(owner, 'order-9f2c', 'fingerprint-two')),
  );

  expect(conflict).toBeInstanceOf(ServiceError);
  expect((conflict as ServiceError).code).toBe('IDEMPOTENCY_KEY_CONFLICT');
  expect(await eventsOf(owner)).toHaveLength(1);
  expect(await committedCalls(owner)).toBe(1);
}, 120_000);
