import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { normaliseUsage } from '../../src/ai/usage-normaliser';
import { reportedInputTokens } from '../../src/ai/usage-report';
import type { ProviderSurface, ProviderUsageSection } from '../../src/ai/provider-adapter';

   
                        
  
                                                                                              
                                                             
   

const projectRoot = join(__dirname, '..', '..');

const RESPONSES_SECTION: ProviderUsageSection = {
  input_tokens: 1240,
  output_tokens: 312,
  total_tokens: 1552,
  input_tokens_details: { cached_tokens: 640 },
  output_tokens_details: { reasoning_tokens: 118 },
};

                                                                               
const CHAT_SECTION: ProviderUsageSection = {
  prompt_tokens: 1240,
  completion_tokens: 312,
  total_tokens: 1552,
  prompt_tokens_details: { cached_tokens: 640 },
};

                                                                             
function accepted(
  section: ProviderUsageSection | null,
  surface: ProviderSurface,
): ReturnType<typeof normaliseUsage> & { readonly accepted: true } {
  const outcome = normaliseUsage(section, surface);
  if (!outcome.accepted) {
    throw new Error(`the report was refused: ${outcome.detail}`);
  }
  return outcome;
}

                                                                             
function refused(
  section: ProviderUsageSection | null,
  surface: ProviderSurface,
): ReturnType<typeof normaliseUsage> & { readonly accepted: false } {
  const outcome = normaliseUsage(section, surface);
  if (outcome.accepted) {
    throw new Error('the report was accepted');
  }
  return outcome;
}

describe('the usage normaliser', () => {
  it('UT-AIG-06 maps the primary surface onto the four canonical quantities', () => {
    const report = accepted(RESPONSES_SECTION, 'responses').report;

    expect(report.freshInputTokens).toBe(600);
    expect(report.cachedInputTokens).toBe(640);
    expect(report.outputTokens).toBe(312);
    expect(report.reasoningTokens).toBe(118);
    expect(report.reasoningReported).toBe(true);
  });

  it('UT-AIG-06 recovers the reported input count from the canonical report', () => {
    const report = accepted(RESPONSES_SECTION, 'responses').report;

    expect(reportedInputTokens(report)).toBe(1240);
    expect(report.freshInputTokens + report.cachedInputTokens).toBe(1240);
  });

  it('UT-AIG-06 reads the reasoning count from the output detail', () => {
    const withoutDetail = accepted(
      {
        input_tokens: 1240,
        output_tokens: 312,
        total_tokens: 1552,
        input_tokens_details: { cached_tokens: 640 },
      },
      'responses',
    ).report;

    expect(withoutDetail.reasoningTokens).toBeNull();
    expect(withoutDetail.reasoningReported).toBe(false);

    const withZero = accepted(
      {
        input_tokens: 1240,
        output_tokens: 312,
        total_tokens: 1552,
        input_tokens_details: { cached_tokens: 640 },
        output_tokens_details: { reasoning_tokens: 0 },
      },
      'responses',
    ).report;

    expect(withZero.reasoningTokens).toBe(0);
    expect(withZero.reasoningReported).toBe(true);
    expect(withZero.reasoningTokens).not.toBe(withoutDetail.reasoningTokens);
  });

  it('UT-AIG-06 handles the boundary values of the cached count', () => {
    const noCached = accepted(
      { input_tokens: 1240, output_tokens: 312, total_tokens: 1552 },
      'responses',
    ).report;

    expect(noCached.cachedInputTokens).toBe(0);
    expect(noCached.freshInputTokens).toBe(1240);

    const allCached = accepted(
      {
        input_tokens: 1240,
        output_tokens: 312,
        total_tokens: 1552,
        input_tokens_details: { cached_tokens: 1240 },
      },
      'responses',
    ).report;

    expect(allCached.cachedInputTokens).toBe(1240);
    expect(allCached.freshInputTokens).toBe(0);

    const nearlyAll = accepted(
      {
        input_tokens: 1240,
        output_tokens: 312,
        total_tokens: 1552,
        input_tokens_details: { cached_tokens: 1239 },
      },
      'responses',
    ).report;

    expect(nearlyAll.cachedInputTokens).toBe(1239);
    expect(nearlyAll.freshInputTokens).toBe(1);
  });

  it('UT-AIG-07 maps the fallback surface onto the same quantities with no reasoning count', () => {
    const report = accepted(CHAT_SECTION, 'chat').report;

    expect(report.freshInputTokens).toBe(600);
    expect(report.cachedInputTokens).toBe(640);
    expect(report.outputTokens).toBe(312);
    expect(report.reasoningTokens).toBeNull();
    expect(report.reasoningReported).toBe(false);
    expect(reportedInputTokens(report)).toBe(1240);
  });

  it('UT-AIG-07 gives both directions the same shape and one honest difference', () => {
    const primary = accepted(RESPONSES_SECTION, 'responses').report;
    const fallback = accepted(CHAT_SECTION, 'chat').report;

    expect(Object.keys(primary).sort()).toEqual(Object.keys(fallback).sort());
    expect(primary.freshInputTokens).toBe(fallback.freshInputTokens);
    expect(primary.cachedInputTokens).toBe(fallback.cachedInputTokens);
    expect(primary.outputTokens).toBe(fallback.outputTokens);
    expect(primary.reasoningTokens).not.toBe(fallback.reasoningTokens);
    expect(primary.reasoningReported).toBe(true);
    expect(fallback.reasoningReported).toBe(false);
  });

  it('UT-AIG-07 knows the surface from the call and not from the payload', () => {
    const primaryPayloadOnTheFallback = refused(RESPONSES_SECTION, 'chat');
    const fallbackPayloadOnThePrimary = refused(CHAT_SECTION, 'responses');

    expect(primaryPayloadOnTheFallback.reason).toBe('missing-value');
    expect(fallbackPayloadOnThePrimary.reason).toBe('missing-value');
  });

  it('UT-AIG-08 refuses a missing input count and a missing output count', () => {
    const noInput = refused({ output_tokens: 312, total_tokens: 312 }, 'responses');
    const noOutput = refused({ input_tokens: 1240, total_tokens: 1240 }, 'responses');

    expect(noInput.reason).toBe('missing-value');
    expect(noOutput.reason).toBe('missing-value');
    expect(noInput.detail).toContain('input');
    expect(noOutput.detail).toContain('output');
  });

  it('UT-AIG-08 refuses a count that is negative or is not a whole number', () => {
    const negativeInput = refused(
      { input_tokens: -1, output_tokens: 312, total_tokens: 311 },
      'responses',
    );
    const negativeCached = refused(
      {
        input_tokens: 1240,
        output_tokens: 312,
        total_tokens: 1552,
        input_tokens_details: { cached_tokens: -1 },
      },
      'responses',
    );
    const negativeOutput = refused(
      { input_tokens: 1240, output_tokens: -312, total_tokens: 928 },
      'responses',
    );
    const fractionalInput = refused(
      { input_tokens: 1240.5, output_tokens: 312, total_tokens: 1552.5 },
      'responses',
    );
    const fractionalOutput = refused(
      { input_tokens: 1240, output_tokens: 312.5, total_tokens: 1552.5 },
      'responses',
    );
    const unusableCached = refused(
      {
        input_tokens: 1240,
        output_tokens: 312,
        total_tokens: 1552,
        input_tokens_details: { cached_tokens: 'many' },
      },
      'responses',
    );

    for (const outcome of [
      negativeInput,
      negativeCached,
      negativeOutput,
      fractionalInput,
      fractionalOutput,
      unusableCached,
    ]) {
      expect(outcome.reason).toBe('invalid-value');
    }
  });

  it('UT-AIG-08 refuses a cached count above the reported input count', () => {
    const outcome = refused(
      {
        input_tokens: 640,
        output_tokens: 312,
        total_tokens: 952,
        input_tokens_details: { cached_tokens: 900 },
      },
      'responses',
    );

    expect(outcome.reason).toBe('cached-above-input');
    expect(outcome.detail).toContain('900');
    expect(outcome.detail).toContain('640');
  });

  it('UT-AIG-08 refuses a reasoning count above the reported output count', () => {
    const outcome = refused(
      {
        input_tokens: 1240,
        output_tokens: 312,
        total_tokens: 1552,
        input_tokens_details: { cached_tokens: 640 },
        output_tokens_details: { reasoning_tokens: 400 },
      },
      'responses',
    );

    expect(outcome.reason).toBe('reasoning-above-output');
    expect(outcome.detail).toContain('400');
    expect(outcome.detail).toContain('312');
  });

  it('UT-AIG-08 refuses a reported total that is not the input plus the output', () => {
    const outcome = refused(
      { input_tokens: 1240, output_tokens: 312, total_tokens: 1600 },
      'responses',
    );

    expect(outcome.reason).toBe('total-mismatch');
    expect(outcome.detail).toContain('1600');
  });

  it('UT-AIG-08 refuses a provider that reported no usage at all', () => {
    const outcome = refused(null, 'responses');

    expect(outcome.reason).toBe('missing-value');
    expect(outcome.detail).toContain('usage');
  });

  it('UT-AIG-08 produces no report and no repaired value from any refusal', () => {
    const outcomes = [
      refused({ output_tokens: 312 }, 'responses'),
      refused({ input_tokens: -1, output_tokens: 312 }, 'responses'),
      refused(
        {
          input_tokens: 640,
          output_tokens: 312,
          total_tokens: 952,
          input_tokens_details: { cached_tokens: 900 },
        },
        'responses',
      ),
      refused({ input_tokens: 1240, output_tokens: 312, total_tokens: 1600 }, 'responses'),
    ];

    for (const outcome of outcomes) {
      expect(outcome.accepted).toBe(false);
      expect('report' in outcome).toBe(false);
    }
  });

  it('UT-AIG-08 accepts the well-formed report beside every refused one', () => {
    const report = accepted(RESPONSES_SECTION, 'responses').report;

    expect(report.freshInputTokens).toBe(600);
    expect(report.cachedInputTokens).toBe(640);
    expect(report.outputTokens).toBe(312);
    expect(report.reasoningTokens).toBe(118);
  });

  it('UT-AIG-08 knows nothing about money', () => {
    const source = readFileSync(
      join(projectRoot, 'src', 'ai', 'usage-normaliser.ts'),
      'utf8',
    ).toLowerCase();

    for (const word of ['price', 'plan', 'allowance', 'budget', 'cost']) {
      expect(source).not.toContain(word);
    }
  });
});
