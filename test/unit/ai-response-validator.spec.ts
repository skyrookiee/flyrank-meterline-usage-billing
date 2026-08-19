import { validateAnswer } from '../../src/ai/response-validator';
import type { CompletionResponse } from '../../src/ai/provider-port';
import type { CanonicalUsageReport } from '../../src/ai/usage-report';

   
                          
  
                                                                                           
                                                                                               
   

const CEILING = 4000;

const REPORT: CanonicalUsageReport = {
  freshInputTokens: 600,
  cachedInputTokens: 640,
  outputTokens: 312,
  reasoningTokens: 118,
  reasoningReported: true,
};

function answer(changes: Partial<CompletionResponse> = {}): CompletionResponse {
  return {
    content: 'The Free plan allows 1000 calls.',
    reasoningContent: null,
    finishReason: 'stop',
    model: 'MiniMax-M3.1-Flash',
    providerRequestId: 'req-0001',
    usage: REPORT,
    ...changes,
  };
}

                                                                                         
function discardedReason(changes: Partial<CompletionResponse>): string {
  const outcome = validateAnswer(answer(changes), CEILING);
  if (outcome.accepted) {
    throw new Error('the answer was accepted');
  }
  return outcome.reason;
}

describe('the response validator', () => {
  it('UT-AIG-11 accepts a well-formed answer', () => {
    const outcome = validateAnswer(answer(), CEILING);

    expect(outcome.accepted).toBe(true);
    if (outcome.accepted) {
      expect(outcome.response.content).toBe('The Free plan allows 1000 calls.');
      expect(outcome.response.providerRequestId).toBe('req-0001');
    }
  });

  it('UT-AIG-11 discards an answer with no content', () => {
    expect(discardedReason({ content: '' })).toBe('no-content');
    expect(discardedReason({ content: '   \n  ' })).toBe('no-content');
  });

  it('UT-AIG-11 discards an answer whose reported output count is above the ceiling', () => {
    const overCap: CanonicalUsageReport = { ...REPORT, outputTokens: CEILING + 1 };

    expect(discardedReason({ usage: overCap })).toBe('over-size-cap');
  });

  it('UT-AIG-11 judges the size by the reported count and never by measuring the text', () => {
    const longText = 'a'.repeat(10000);
    const shortText = 'ok';

    const judgedByTheText = validateAnswer(answer({ content: longText }), CEILING);
    const judgedByTheReport = validateAnswer(
      answer({
        content: shortText,
        usage: { ...REPORT, outputTokens: CEILING + 1 },
      }),
      CEILING,
    );

    expect(judgedByTheText.accepted).toBe(true);
    expect(judgedByTheReport.accepted).toBe(false);
    if (!judgedByTheReport.accepted) {
      expect(judgedByTheReport.reason).toBe('over-size-cap');
    }
  });

  it('UT-AIG-11 discards an answer that stopped at the ceiling', () => {
    expect(discardedReason({ finishReason: 'length' })).toBe('truncated');
  });

  it('UT-AIG-11 discards an answer with a stop reason the service does not know', () => {
    expect(discardedReason({ finishReason: 'mystery' })).toBe('unrecognised-answer');
  });

  it('UT-AIG-11 discards an answer that reports a tool call', () => {
    expect(discardedReason({ finishReason: 'tool_calls' })).toBe('tool-call');
  });

  it('UT-AIG-11 discards an answer the provider filtered', () => {
    expect(discardedReason({ finishReason: 'content_filter' })).toBe('content-filtered');
  });

  it('UT-AIG-11 discards an answer with no usage report', () => {
    expect(discardedReason({ usage: null })).toBe('inconsistent-report');
  });

  it('UT-AIG-11 never returns a partly accepted answer', () => {
    const outcome = validateAnswer(answer({ content: '' }), CEILING);

    expect(outcome.accepted).toBe(false);
    if (!outcome.accepted) {
      expect('response' in outcome).toBe(false);
      expect(outcome.detail.length).toBeGreaterThan(0);
    }
  });

  it('UT-AIG-11 accepts an answer whose reported output count is exactly the ceiling', () => {
    const atCap: CanonicalUsageReport = { ...REPORT, outputTokens: CEILING };

    const outcome = validateAnswer(answer({ usage: atCap }), CEILING);

    expect(outcome.accepted).toBe(true);
  });
});
