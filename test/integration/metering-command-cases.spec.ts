   
                                                             
  
                                                                                  
                                                                       
   

import { ServiceError } from '../../src/errors/service-error';
import {
  startFixture,
  stopFixture,
  command,
  request,
  eventsOf,
  committedCalls,
  insertCalls,
  createTenant,
  failureOf,
} from './metering-command-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('refuses a request over the allowance and leaves the store as it was', async () => {
  const owner = await createTenant('Refused Co', 'refused-co', 'free', 'active');
  await insertCalls(owner, 1000, 'bulk');

  const failure = await failureOf(() =>
    command.execute(request(owner, 'refused-key', 'fingerprint-refused')),
  );

  expect(failure).toBeInstanceOf(ServiceError);
  expect((failure as ServiceError).code).toBe('PLAN_LIMIT_EXCEEDED');
  expect(await eventsOf(owner)).toHaveLength(1000);
  expect(await committedCalls(owner)).toBe(1000);
}, 120_000);
