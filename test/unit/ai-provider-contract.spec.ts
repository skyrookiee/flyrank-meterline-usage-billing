import type { ServiceConfiguration } from '../../src/config/configuration';
import { Secret } from '../../src/config/configuration';
import { ProviderAdapter } from '../../src/ai/provider-adapter';
import { normaliseUsage } from '../../src/ai/usage-normaliser';
import { chatPayload, responsesPayload } from '../helpers/provider-double-payloads';
import { ProviderStub } from '../helpers/provider-stub';

   
                                         
  
                                                                                         
                                                                                        
                                                                                        
                          
   

const PROVIDER_KEY = 'meterline-test-provider-key-value-0001';

function adapter(stub: ProviderStub, overrides: Partial<ServiceConfiguration> = {}) {
  const configuration = {
    openaiBaseUrl: stub.url,
    openaiApiKey: new Secret(PROVIDER_KEY),
    openaiModel: 'meterline-contract-model',
    aiTransport: 'responses',
    aiTimeoutMs: 1000,
    ...overrides,
  } as ServiceConfiguration;

  return new ProviderAdapter(configuration, (section, surface) => {
    const outcome = normaliseUsage(section, surface);
    return outcome.accepted ? outcome.report : null;
  });
}

function request() {
  return {
    tenantId: 'tenant-contract',
    requestId: 'request-contract',
    messages: [
      { role: 'system' as const, content: 'the instruction' },
      { role: 'user' as const, content: 'the question' },
    ],
    maxOutputTokens: 100,
    reasoningEffort: 'medium' as const,
    timeoutMs: 1000,
  };
}

describe('the provider contract', () => {
  let stub: ProviderStub;

  beforeEach(async () => {
    stub = new ProviderStub();
    await stub.start();
  });

  afterEach(async () => {
    await stub.stop();
  });

  it('reads the Responses surface and prices its reported usage', async () => {
    stub.answerResponses({ status: 200, body: responsesPayload() });

    const outcome = await adapter(stub).complete(request());

    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.response.usage).toMatchObject({
        freshInputTokens: 600,
        cachedInputTokens: 640,
        outputTokens: 312,
      });
    }
    expect(stub.calls[0]?.path).toBe('/v1/responses');
    expect(stub.calls[0]?.authorization).toBe(`Bearer ${PROVIDER_KEY}`);
    expect(stub.calls[0]?.body['instructions']).toBe('the instruction');
    expect(stub.calls[0]?.body['input']).toBe('the question');
  });

  it('reads the Chat surface and prices its reported usage', async () => {
    stub.answerChat({ status: 200, body: chatPayload() });

    const outcome = await adapter(stub, { aiTransport: 'chat' }).complete(request());

    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.response.usage).toMatchObject({
        freshInputTokens: 600,
        cachedInputTokens: 640,
        outputTokens: 312,
      });
    }
    expect(stub.calls[0]?.path).toBe('/v1/chat/completions');
    expect(stub.calls[0]?.body['messages']).toBeInstanceOf(Array);
  });

  it('falls back once from Responses to Chat in the automatic mode', async () => {
    stub.answerResponses({ status: 404, body: { error: { message: 'not found' } } });
    stub.answerChat({ status: 200, body: chatPayload() });

    const outcome = await adapter(stub, { aiTransport: 'auto' }).complete(request());

    expect(outcome.ok).toBe(true);
    expect(stub.calls.map((call) => call.path)).toEqual(['/v1/responses', '/v1/chat/completions']);
  });

  it('answers a provider error as a failure with the provider status', async () => {
    stub.answerResponses({ status: 500, body: { error: { message: 'broken' } } });

    const outcome = await adapter(stub).complete(request());

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.failure.providerStatus).toBe(500);
    }
  });

  it('answers a slow provider as a timeout', async () => {
    stub.answerResponses({ status: 200, body: responsesPayload(), delayMs: 250 });

    const outcome = await adapter(stub, { aiTimeoutMs: 50 }).complete({
      ...request(),
      timeoutMs: 50,
    });

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.failure.kind).toBe('timeout');
    }
  });

  it('refuses a usage section whose cached count exceeds its input count', async () => {
    stub.answerResponses({
      status: 200,
      body: responsesPayload({
        usage: {
          input_tokens: 10,
          output_tokens: 5,
          total_tokens: 15,
          input_tokens_details: { cached_tokens: 11 },
        },
      }),
    });

    const outcome = await adapter(stub).complete(request());

    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.response.usage).toBeNull();
    }
  });

  it('refuses a payload it cannot read', async () => {
    stub.answerResponses({ status: 200, body: { unexpected: true } });

    const outcome = await adapter(stub).complete(request());

    expect(outcome.ok).toBe(false);
  });
});
