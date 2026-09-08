   
                                                        
  
                                                                                  
                                                                       
   

import { AccessTokenService } from '../../src/identity/access-token';
import request from 'supertest';
import { SIGNING_SECRET, OTHER_SECRET, LIFETIME, TestClock } from './meter-route-fixtures';
import type { FailureBody } from './meter-route-fixtures';
import {
  startFixture,
  stopFixture,
  server,
  register,
  eventsOf,
  countEvents,
} from './meter-route-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-MTR-06 refuses every bad token alike and writes nothing', async () => {
  const owner = await register('Refused Co', 'refused@example.com');
  const before = await countEvents();

  const forged = new AccessTokenService(OTHER_SECRET, LIFETIME, new TestClock(new Date())).issue(
    owner.user.id,
    owner.tenant.id,
    'owner',
  );
  const expired = new AccessTokenService(
    SIGNING_SECRET,
    LIFETIME,
    new TestClock(new Date(Date.now() - (LIFETIME + 60) * 1000)),
  ).issue(owner.user.id, owner.tenant.id, 'owner');

  const attempts: readonly {
    readonly label: string;
    readonly headers: Record<string, string>;
  }[] = [
    { label: 'no token at all', headers: {} },
    { label: 'a malformed header', headers: { Authorization: 'Bearer' } },
    { label: 'a wrongly signed token', headers: { Authorization: `Bearer ${forged.token}` } },
    { label: 'an expired token', headers: { Authorization: `Bearer ${expired.token}` } },
  ];

  const answers: FailureBody[] = [];
  for (const attempt of attempts) {
    const response = await request(server)
      .post('/v1/meter')
      .set('Idempotency-Key', 'refused-key')
      .set(attempt.headers);

    console.log(`the answer to ${attempt.label}`, response.body);

    expect(response.status).toBe(401);
    answers.push(response.body as FailureBody);
  }

  for (const answer of answers) {
    expect(answer.error.code).toBe('UNAUTHORIZED');
    expect(answer.error.message).toBe(answers[0]?.error.message);
    expect(answer.error.details).toBeUndefined();
  }
  expect(new Set(answers.map((answer) => answer.error.requestId)).size).toBe(4);

  expect(await countEvents()).toBe(before);
  expect(await eventsOf(owner.tenant.id)).toHaveLength(0);
}, 120_000);
