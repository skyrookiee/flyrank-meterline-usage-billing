import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildUsageReport } from '../../src/ai/usage-report';
import type { CanonicalUsageReport } from '../../src/ai/usage-report';
import type {
  AiProviderPort,
  CompletionRequest,
  CompletionResponse,
  ProviderOutcome,
} from '../../src/ai/provider-port';

   
                                           
  
                                                                                            
                                                                     
   

const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

const REQUEST: CompletionRequest = {
  tenantId: '2b0d5a41-9d1f-4a1e-9d3a-0f1e2d3c4b5a',
  requestId: '06GQVNG5R825E4WYTC84RFS3QM',
  messages: [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'How many calls does a plan allow?' },
  ],
  maxOutputTokens: 4000,
  reasoningEffort: 'xhigh',
  timeoutMs: 30000,
};

                                                                                  
function answerOf(usage: CanonicalUsageReport | null): CompletionResponse {
  return {
    content: 'The Free plan allows one thousand calls.',
    reasoningContent: null,
    finishReason: 'stop',
    model: 'MiniMax-M3.1-Flash',
    providerRequestId: 'provider-request-9f2c',
    usage,
  };
}

                                                                        
class StandInProvider implements AiProviderPort {
  readonly seen: CompletionRequest[] = [];

  constructor(private readonly answer: CompletionResponse) {}

  complete(request: CompletionRequest): Promise<ProviderOutcome> {
    this.seen.push(request);
    return Promise.resolve({ ok: true, response: this.answer });
  }
}

                                                                                         
interface Consumption {
  readonly content: string;
  readonly model: string;
  readonly reportedInputTokens: number | null;
  readonly reasoningReported: boolean;
}

                                                                                   
function consume(outcome: ProviderOutcome): Consumption {
  if (!outcome.ok) {
    throw new Error(`the provider failed: ${outcome.failure.message}`);
  }
  const usage = outcome.response.usage;
  return {
    content: outcome.response.content,
    model: outcome.response.model,
    reportedInputTokens: usage === null ? null : usage.freshInputTokens + usage.cachedInputTokens,
    reasoningReported: usage === null ? false : usage.reasoningReported,
  };
}

describe('the AI provider port', () => {
  it('UT-AIG-02 carries everything the provider call needs, and defaults none of it', async () => {
    const standIn = new StandInProvider(answerOf(null));

    await standIn.complete(REQUEST);

    const seen = standIn.seen[0];
    expect(seen?.tenantId).toBe(REQUEST.tenantId);
    expect(seen?.requestId).toBe(REQUEST.requestId);
    expect(seen?.messages).toEqual(REQUEST.messages);
    expect(seen?.maxOutputTokens).toBe(REQUEST.maxOutputTokens);
    expect(seen?.reasoningEffort).toBe(REQUEST.reasoningEffort);
    expect(seen?.timeoutMs).toBe(REQUEST.timeoutMs);
  });

  it('UT-AIG-02 carries the answer, the finish reason, the model, and the provider identifier', async () => {
    const standIn = new StandInProvider(answerOf(null));

    const outcome = await standIn.complete(REQUEST);

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) {
      return;
    }
    expect(outcome.response.content).toBe('The Free plan allows one thousand calls.');
    expect(outcome.response.finishReason).toBe('stop');
    expect(outcome.response.model).toBe('MiniMax-M3.1-Flash');
    expect(outcome.response.providerRequestId).toBe('provider-request-9f2c');
  });

  it('UT-AIG-02 handles a provider that omits its request identifier rather than refusing it', async () => {
    const standIn = new StandInProvider({
      ...answerOf(null),
      providerRequestId: null,
    });

    const outcome = await standIn.complete(REQUEST);

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) {
      return;
    }
    expect(outcome.response.providerRequestId).toBeNull();
  });

  it('UT-AIG-02 produces no report when the provider reported no quantities', async () => {
    expect(buildUsageReport(null)).toBeNull();

    const standIn = new StandInProvider(answerOf(null));

    const outcome = await standIn.complete(REQUEST);

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) {
      return;
    }
    expect(outcome.response.usage).toBeNull();
    expect(consume(outcome).reportedInputTokens).toBeNull();
  });

  it('UT-AIG-02 reports a provider failure as a typed outcome rather than a thrown error', async () => {
    const failing: AiProviderPort = {
      complete(): Promise<ProviderOutcome> {
        return Promise.resolve({
          ok: false,
          failure: { kind: 'timeout', message: 'the provider did not answer in time' },
        });
      },
    };

    const outcome = await failing.complete(REQUEST);

    expect(outcome.ok).toBe(false);
    if (outcome.ok) {
      return;
    }
    expect(outcome.failure.kind).toBe('timeout');
    expect(outcome.failure.message).toBe('the provider did not answer in time');
  });

  it('UT-AIG-02 is substitutable: both surfaces are consumed in exactly the same way', async () => {
    const withReasoning = new StandInProvider(
      answerOf(
        buildUsageReport({
          inputTokens: 1240,
          cachedInputTokens: 640,
          outputTokens: 312,
          reasoningTokens: 118,
        }),
      ),
    );
    const withoutReasoning = new StandInProvider(
      answerOf(
        buildUsageReport({
          inputTokens: 1240,
          cachedInputTokens: 640,
          outputTokens: 312,
          reasoningTokens: null,
        }),
      ),
    );

    const first = consume(await withReasoning.complete(REQUEST));
    const second = consume(await withoutReasoning.complete(REQUEST));

    expect(first.content).toBe(second.content);
    expect(first.model).toBe(second.model);
    expect(first.reportedInputTokens).toBe(1240);
    expect(second.reportedInputTokens).toBe(1240);
    expect(first.reasoningReported).toBe(true);
    expect(second.reasoningReported).toBe(false);
  });

  it('UT-AIG-02 is free of transport, of credential, and of business', () => {
    const port = readFileSync(join(SOURCE_ROOT, 'ai', 'provider-port.ts'), 'utf8').toLowerCase();
    const report = readFileSync(join(SOURCE_ROOT, 'ai', 'usage-report.ts'), 'utf8').toLowerCase();

    for (const source of [port, report]) {
      for (const forbidden of [
        'secret',
        'credential',
        'apikey',
        'api_key',
        'baseurl',
        'base_url',
        'http',
        'axios',
        'fetch(',
        'openai',
        'minimax',
        'plan',
        'price',
        'allowance',
        'budget',
      ]) {
        expect(source).not.toContain(forbidden);
      }
    }
  });
});
