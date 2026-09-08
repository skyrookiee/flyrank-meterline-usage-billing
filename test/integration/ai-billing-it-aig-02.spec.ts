   
                                                       
  
                                                                                  
                                                                       
   

import { DOUBLE_CONTENT } from '../helpers/provider-double';
import { DOUBLE_MODEL } from '../helpers/provider-double';
import { DOUBLE_REQUEST_ID } from '../helpers/provider-double';
import { responsesPayload } from '../helpers/provider-double';
import {} from './ai-billing-fixtures';
import type { GenerateBody, FailureBody } from './ai-billing-fixtures';
import {
  startFixture,
  stopFixture,
  provider,
  register,
  generate,
  eventsOf,
  countEventsOf,
} from './ai-billing-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-AIG-02 records the provider\u2019s own report on the event', async () => {
  const session = await register('AI Ledger Co', 'ai-ledger@example.com');

  const response = await generate(session.accessToken, 'ai-key-1', {
    prompt: 'How many calls does the Free plan allow?',
  });

  expect(response.status).toBe(201);
  const body = response.body as GenerateBody;

  expect(body.completion.content).toBe(DOUBLE_CONTENT);
  expect(body.completion.finishReason).toBe('stop');
  expect(body.completion.model).toBe(DOUBLE_MODEL);
  expect(body.completion.providerRequestId).toBe(DOUBLE_REQUEST_ID);
  expect(body.usage).toEqual({
    inputTokens: 1240,
    cachedInputTokens: 640,
    outputTokens: 312,
    reasoningTokens: 118,
    reasoningReported: true,
  });
  expect(body.cost.costNano).toBe(667200);
  expect(body.cost.costUsd).toBe('0.000667');
  expect(body.cost.breakdown).toEqual({
    freshInputTokens: 600,
    freshInputNano: 180000,
    cachedInputTokens: 640,
    cachedInputNano: 19200,
    outputTokens: 312,
    outputNano: 468000,
    overageTokens: 0,
    overageNano: 0,
  });
  expect(body.usageEvent.dimension).toBe('ai_token');
  expect(body.usageEvent.quantity).toBe(1552);

  const rows = await eventsOf(session.tenant.id);
  expect(rows).toHaveLength(1);
  const row = rows[0];
  if (row === undefined) {
    return;
  }

  expect(row['usage_dimension']).toBe('ai_token');
  expect(row['usage_type']).toBe('ai_token');
  expect(Number(row['quantity'])).toBe(1552);
  expect(Number(row['cost_nano'])).toBe(667200);
  expect(row['usage_detail']).toEqual({
    inputTokens: 1240,
    cachedInputTokens: 640,
    outputTokens: 312,
    reasoningTokens: 118,
    reasoningReported: true,
  });
  expect(row['provider']).toBe('provider.invalid');
  expect(row['provider_request_id']).toBe(DOUBLE_REQUEST_ID);
  expect(row['pricing_version']).toBe('v1');
  expect(row['idempotency_key']).toBe('ai-key-1');
  expect(row['id']).toBe(body.usageEvent.id);

  const periodStart = row['period_start'];
  const periodEnd = row['period_end'];
  expect(periodStart).toBeInstanceOf(Date);
  expect(periodEnd).toBeInstanceOf(Date);
  if (!(periodStart instanceof Date) || !(periodEnd instanceof Date)) {
    return;
  }
  expect(periodStart.toISOString()).toBe(body.usageEvent.periodStart);
  expect(periodEnd.toISOString()).toBe(body.usageEvent.periodEnd);

                                                                           
  provider.answerWith(
    responsesPayload({
      usage: {
        input_tokens: 10,
        output_tokens: 312,
        total_tokens: 322,
        input_tokens_details: { cached_tokens: 20 },
        output_tokens_details: { reasoning_tokens: 118 },
      },
    }),
  );
  const refused = await generate(session.accessToken, 'ai-key-2', {
    prompt: 'An unusable report.',
  });

  expect(refused.status).toBe(502);
  expect((refused.body as FailureBody).error.code).toBe('PROVIDER_ERROR');
  expect(await countEventsOf(session.tenant.id)).toBe(1);

  provider.answerWith(responsesPayload());
});
