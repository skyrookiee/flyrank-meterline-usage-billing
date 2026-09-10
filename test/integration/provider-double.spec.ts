import { join } from 'node:path';
import { ProviderAdapter } from '../../src/ai/provider-adapter';
import type { CompletionRequest, ProviderOutcome } from '../../src/ai/provider-port';
import { normaliseUsage } from '../../src/ai/usage-normaliser';
import { validateAnswer } from '../../src/ai/response-validator';
import { validateConfiguration } from '../../src/config/validate';
import type { ServiceConfiguration } from '../../src/config/configuration';
import {
  CHAT_USAGE,
  DOUBLE_CONTENT,
  DOUBLE_MODEL,
  DOUBLE_REQUEST_ID,
  ProviderDouble,
  RESPONSES_USAGE,
  responsesPayload,
} from '../helpers/provider-double';
import type { ProviderFault } from '../helpers/provider-double';

   
                                                                      
  
                                                                                                 
                                                                                            
                                                                                      
   

const projectRoot = join(__dirname, '..', '..');

const CREDENTIAL = 'meterline-test-provider-key-value-0001';
const MODEL = 'MiniMax-M3.1-Flash';
const EFFORT = 'xhigh';
const CEILING = 4000;
const BASE_URL = 'https://provider.invalid/v1';

const TENANT = '2b0d5a41-9d1f-4a1e-9d3a-0f1e2d3c4b5a';
const REQUEST_ID = '06GQVNG5R825E4WYTC84RFS3QM';

const REQUEST: CompletionRequest = {
  tenantId: TENANT,
  requestId: REQUEST_ID,
  messages: [
    { role: 'system', content: 'You are Meterline. Answer the question and nothing else.' },
    { role: 'user', content: 'How many calls does the Free plan allow?' },
  ],
  maxOutputTokens: CEILING,
  reasoningEffort: EFFORT,
  timeoutMs: 30_000,
};

                                                                   
function configurationOf(transport?: string): ServiceConfiguration {
  const environment: NodeJS.ProcessEnv = {
    JWT_SECRET: 'meterline-test-signing-secret-value-0001',
    STRIPE_PROTOCOL: 'http',
    PAYMENT_PROVIDER: 'mock',
    STRIPE_HOST: 'localhost',
    STRIPE_PORT: '9100',
    STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
    STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
    STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
    PUBLIC_BASE_URL: 'http://localhost:3200',
    DATABASE_URL: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    DATABASE_STATEMENT_TIMEOUT_MS: '15000',
    MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
    AI_MODE: 'live',
    OPENAI_BASE_URL: BASE_URL,
    OPENAI_API_KEY: CREDENTIAL,
    OPENAI_MODEL: MODEL,
    OPENAI_REASONING_EFFORT: EFFORT,
    MAX_OUTPUT_TOKENS: String(CEILING),
    AI_TIMEOUT_MS: '30000',
  };
  if (transport !== undefined) {
    environment['AI_TRANSPORT'] = transport;
  }

  const result = validateConfiguration(environment);
  if (!result.ok) {
    throw new Error(
      `the configuration was refused: ${result.problems.map((problem) => problem.variable).join(', ')}`,
    );
  }
  return result.config;
}

function adapterOn(surface: 'responses' | 'chat', transport?: string): ProviderAdapter {
  return new ProviderAdapter(configurationOf(transport), (section) => {
    const outcome = normaliseUsage(section, surface);
    return outcome.accepted ? outcome.report : null;
  });
}

function causeOf(outcome: ProviderOutcome): string {
  return outcome.ok ? 'success' : outcome.failure.kind;
}

                                                                       
async function until(reached: () => boolean): Promise<void> {
  for (let turn = 0; turn < 200 && !reached(); turn += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

describe('the deterministic provider double', () => {
  let provider: ProviderDouble;

  beforeEach(() => {
    provider = new ProviderDouble();
    provider.install();
  });

  afterEach(() => {
    provider.restore();
  });

  it('IT-AIG-04 proves the double against the shipped adapter and the shipped normaliser', async () => {
    const primary = await adapterOn('responses').complete(REQUEST);

    expect(primary.ok).toBe(true);
    if (!primary.ok) {
      return;
    }

    expect(primary.response.content).toBe(DOUBLE_CONTENT);
    expect(primary.response.model).toBe(DOUBLE_MODEL);
    expect(primary.response.providerRequestId).toBe(DOUBLE_REQUEST_ID);
    expect(primary.response.finishReason).toBe('stop');
    expect(primary.response.usage).toEqual({
      freshInputTokens: 600,
      cachedInputTokens: 640,
      outputTokens: 312,
      reasoningTokens: 118,
      reasoningReported: true,
    });

    const fallback = await adapterOn('chat', 'chat').complete(REQUEST);

    expect(fallback.ok).toBe(true);
    if (!fallback.ok) {
      return;
    }

    expect(fallback.response.content).toBe(DOUBLE_CONTENT);
    expect(fallback.response.usage).toEqual({
      freshInputTokens: 600,
      cachedInputTokens: 640,
      outputTokens: 312,
      reasoningTokens: null,
      reasoningReported: false,
    });

                                                                                
    expect(RESPONSES_USAGE['input_tokens']).toBe(1240);
    expect(RESPONSES_USAGE['output_tokens']).toBe(312);
    expect(RESPONSES_USAGE['output_tokens_details']).toEqual({ reasoning_tokens: 118 });
    expect(CHAT_USAGE['prompt_tokens']).toBe(1240);
    expect(CHAT_USAGE['completion_tokens']).toBe(312);
    expect(CHAT_USAGE['output_tokens']).toBeUndefined();
    expect(CHAT_USAGE['prompt_tokens_details']).toEqual({ cached_tokens: 640 });

    const failures: readonly { readonly fault: ProviderFault; readonly cause: string }[] = [
      { fault: { kind: 'timeout' }, cause: 'timeout' },
      { fault: { kind: 'unreachable' }, cause: 'unavailable' },
      { fault: { kind: 'refused' }, cause: 'unavailable' },
      { fault: { kind: 'status', status: 500 }, cause: 'error' },
      { fault: { kind: 'status', status: 429 }, cause: 'unavailable' },
      { fault: { kind: 'envelope', status: 429, code: 'rate_limit' }, cause: 'unavailable' },
      { fault: { kind: 'envelope', status: 500, code: 'request_timeout' }, cause: 'timeout' },
      { fault: { kind: 'envelope', status: 500, code: 'invalid_api_key' }, cause: 'error' },
    ];

    for (const failure of failures) {
      provider.failWith(failure.fault);
      const outcome = await adapterOn('responses').complete(REQUEST);
      expect(causeOf(outcome)).toBe(failure.cause);
    }

    provider.failWith(null);

    const before = provider.calls;
    await adapterOn('responses').complete(REQUEST);
    await adapterOn('responses').complete(REQUEST);

    expect(provider.calls).toBe(before + 2);
    expect(provider.requests).toHaveLength(before + 2);

    const recorded = provider.lastRequest;
    expect(recorded).toBeDefined();
    expect(recorded?.['url']).toBe(`${BASE_URL}/responses`);
    expect(recorded?.['method']).toBe('POST');
    expect(recorded?.['headers']['authorization']).toBe(`Bearer ${CREDENTIAL}`);
    expect(recorded?.['body']).toMatchObject({
      model: MODEL,
      max_output_tokens: CEILING,
      reasoning: { effort: EFFORT },
    });

                                                              
    provider.hold();
    const pending = adapterOn('responses').complete(REQUEST);
    await until(() => provider.calls === before + 3);
    expect(provider.calls).toBe(before + 3);
    provider.release();
    const outcome = await pending;
    expect(outcome.ok).toBe(true);
    expect(provider.calls).toBe(before + 3);
  });

  it('IT-AIG-04 produces every unusable answer the service refuses', async () => {
                                                                                      
    provider.answerWith(responsesPayload({ content: '' }));
    const empty = await adapterOn('responses').complete(REQUEST);
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.failure.kind).toBe('error');
    }

                                         
    const refused: readonly {
      readonly payload: Record<string, unknown>;
      readonly reason: string;
    }[] = [
      {
        payload: responsesPayload({
          usage: {
            input_tokens: 1240,
            output_tokens: 4001,
            total_tokens: 5241,
            input_tokens_details: { cached_tokens: 640 },
            output_tokens_details: { reasoning_tokens: 118 },
          },
        }),
        reason: 'over-size-cap',
      },
      { payload: responsesPayload({ finishReason: 'length' }), reason: 'truncated' },
      { payload: responsesPayload({ finishReason: 'content_filter' }), reason: 'content-filtered' },
      { payload: responsesPayload({ finishReason: 'tool_calls' }), reason: 'tool-call' },
      { payload: responsesPayload({ finishReason: 'mystery' }), reason: 'unrecognised-answer' },
    ];

    for (const answer of refused) {
      provider.answerWith(answer.payload);
      const outcome = await adapterOn('responses').complete(REQUEST);
      expect(outcome.ok).toBe(true);
      if (!outcome.ok) {
        return;
      }
      const judgement = validateAnswer(outcome.response, CEILING);
      expect(judgement.accepted).toBe(false);
      if (!judgement.accepted) {
        expect(judgement.reason).toBe(answer.reason);
      }
    }

                                                                  
    const inconsistent: readonly {
      readonly usage: Record<string, unknown>;
      readonly reason: string;
    }[] = [
      { usage: { output_tokens: 312, total_tokens: 312 }, reason: 'missing-value' },
      { usage: { ...RESPONSES_USAGE, input_tokens: -1 }, reason: 'invalid-value' },
      {
        usage: {
          ...RESPONSES_USAGE,
          input_tokens: 10,
          input_tokens_details: { cached_tokens: 20 },
        },
        reason: 'cached-above-input',
      },
      {
        usage: {
          ...RESPONSES_USAGE,
          output_tokens: 10,
          output_tokens_details: { reasoning_tokens: 20 },
        },
        reason: 'reasoning-above-output',
      },
      { usage: { ...RESPONSES_USAGE, total_tokens: 9999 }, reason: 'total-mismatch' },
    ];

    for (const report of inconsistent) {
      const normalised = normaliseUsage(report.usage, 'responses');
      expect(normalised.accepted).toBe(false);
      if (!normalised.accepted) {
        expect(normalised.reason).toBe(report.reason);
      }

      provider.answerWith(responsesPayload({ usage: report.usage }));
      const outcome = await adapterOn('responses').complete(REQUEST);
      expect(outcome.ok).toBe(true);
      if (!outcome.ok) {
        return;
      }
      expect(outcome.response.usage).toBeNull();

      const judgement = validateAnswer(outcome.response, CEILING);
      expect(judgement.accepted).toBe(false);
      if (!judgement.accepted) {
        expect(judgement.reason).toBe('inconsistent-report');
      }
    }
  });
});
