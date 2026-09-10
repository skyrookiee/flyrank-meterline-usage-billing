import { SimulatedAiProvider } from '../../src/ai/simulator';
import type { CompletionRequest } from '../../src/ai/provider-port';

   
                          
  
                                                                                       
                                                                                        
                                                                                       
                                                    
   
describe('the simulated provider', () => {
  const provider = new SimulatedAiProvider();

  const request = (prompt: string, requestId = 'req-1'): CompletionRequest => ({
    tenantId: 'tenant-1',
    requestId,
    messages: [
      { role: 'system', content: 'You are a helpful assistant.' },
      { role: 'user', content: prompt },
    ],
    maxOutputTokens: 4000,
    reasoningEffort: 'medium',
    timeoutMs: 30_000,
  });

  it('UT-AI-01 answers with counts the pricing rules accept', async () => {
    const answer = await provider.complete(request('How much does a cached input token cost?'));

    console.log('the answer', answer);

    expect(answer.ok).toBe(true);
    if (!answer.ok) {
      return;
    }
    const usage = answer.response.usage;
    expect(usage).not.toBeNull();
    if (usage === null) {
      return;
    }
    expect(usage.cachedInputTokens).toBeLessThanOrEqual(
      usage.freshInputTokens + usage.cachedInputTokens,
    );
    expect(usage.reasoningTokens).not.toBeNull();
    expect(usage.reasoningTokens ?? 0).toBeLessThanOrEqual(usage.outputTokens);
    expect(usage.reasoningReported).toBe(true);
    expect(answer.response.finishReason).toBe('stop');
  });

  it('UT-AI-01 counts a longer prompt higher', async () => {
    const short = await provider.complete(request('hello', 'req-short'));
    const long = await provider.complete(request('hello '.repeat(100), 'req-long'));

    console.log('the short answer', short, 'the long answer', long);

    if (!short.ok || !long.ok) {
      throw new Error('the simulator never fails.');
    }
    const shortUsage = short.response.usage;
    const longUsage = long.response.usage;
    expect(shortUsage).not.toBeNull();
    expect(longUsage).not.toBeNull();
    const shortInput = (shortUsage?.freshInputTokens ?? 0) + (shortUsage?.cachedInputTokens ?? 0);
    const longInput = (longUsage?.freshInputTokens ?? 0) + (longUsage?.cachedInputTokens ?? 0);
    expect(longInput).toBeGreaterThan(shortInput);
  });

  it('UT-AI-01 answers the same call the same way', async () => {
    const first = await provider.complete(request('the same question', 'req-same'));
    const second = await provider.complete(request('the same question', 'req-same'));

    console.log('the first answer', first, 'the second answer', second);

    expect(second).toEqual(first);
  });

  it('UT-AI-01 never opens a socket', async () => {
    const original = globalThis.fetch;
    let called = false;
    globalThis.fetch = () => {
      called = true;
      return Promise.reject(new Error('the simulator must not reach the network.'));
    };

    try {
      await provider.complete(request('no network', 'req-offline'));
    } finally {
      globalThis.fetch = original;
    }
    expect(called).toBe(false);
  });
});
