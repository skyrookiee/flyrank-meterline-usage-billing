   
                                                       
  
                                                                                  
                                                                       
   

import type { FailureBody } from './ai-billing-fixtures';
import {
  startFixture,
  stopFixture,
  provider,
  register,
  generate,
  countEventsOf,
  committedTokens,
} from './ai-billing-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-AIG-03 keeps the key usable after a failure and spends it once after a success', async () => {
  const session = await register('AI Key Co', 'ai-key@example.com');

  provider.failWith({ kind: 'timeout' });
  const failed = await generate(session.accessToken, 'ai-key-3', {
    prompt: 'The first attempt.',
  });

  expect(failed.status).toBe(504);
  expect((failed.body as FailureBody).error.code).toBe('PROVIDER_TIMEOUT');
  expect(await countEventsOf(session.tenant.id)).toBe(0);
  expect(await committedTokens(session.tenant.id)).toBe(0);

  provider.failWith(null);
  const retried = await generate(session.accessToken, 'ai-key-3', {
    prompt: 'The first attempt.',
  });

  expect(retried.status).toBe(201);
  expect(await countEventsOf(session.tenant.id)).toBe(1);
  expect(await committedTokens(session.tenant.id)).toBe(1552);

  const replay = await generate(session.accessToken, 'ai-key-3', {
    prompt: 'The first attempt.',
  });

  expect(replay.status).toBe(201);
  expect(replay.text).toBe(retried.text);
  expect(await countEventsOf(session.tenant.id)).toBe(1);
  expect(await committedTokens(session.tenant.id)).toBe(1552);

  const conflict = await generate(session.accessToken, 'ai-key-3', {
    prompt: 'A different question.',
  });

  expect(conflict.status).toBe(409);
  expect((conflict.body as FailureBody).error.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
  expect(await countEventsOf(session.tenant.id)).toBe(1);
  expect(await committedTokens(session.tenant.id)).toBe(1552);
});
