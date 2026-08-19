import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildUsageReport, reportedInputTokens } from '../../src/ai/usage-report';
import type { CanonicalUsageReport, ReportedUsage } from '../../src/ai/usage-report';

   
                                                 
  
                                                                                           
                                                                                     
   

const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

                                                                                                    
const REPORTED: ReportedUsage = {
  inputTokens: 1240,
  cachedInputTokens: 640,
  outputTokens: 312,
  reasoningTokens: 118,
};

                                                                             
function reportOf(reported: ReportedUsage): CanonicalUsageReport {
  const report = buildUsageReport(reported);
  if (report === null) {
    throw new Error('the report was not produced');
  }
  return report;
}

describe('the canonical usage report', () => {
  it('UT-AIG-01 carries exactly the four quantities, and nothing else', () => {
    const report = reportOf(REPORTED);

    expect(Object.keys(report).sort()).toEqual([
      'cachedInputTokens',
      'freshInputTokens',
      'outputTokens',
      'reasoningReported',
      'reasoningTokens',
    ]);
    expect(report.freshInputTokens).toBe(600);
    expect(report.cachedInputTokens).toBe(640);
    expect(report.outputTokens).toBe(312);
    expect(report.reasoningTokens).toBe(118);
  });

  it('UT-AIG-01 derives the fresh count from the reported input and cached counts', () => {
    const report = reportOf(REPORTED);

    expect(report.freshInputTokens).toBe(REPORTED.inputTokens - REPORTED.cachedInputTokens);
  });

  it('UT-AIG-01 recovers the reported input total as the sum of the fresh and cached counts', () => {
    const report = reportOf(REPORTED);

    expect(reportedInputTokens(report)).toBe(REPORTED.inputTokens);
    expect(report.freshInputTokens + report.cachedInputTokens).toBe(REPORTED.inputTokens);
  });

  it('UT-AIG-01 keeps an absent reasoning count apart from a count of zero', () => {
    const absent = reportOf({ ...REPORTED, reasoningTokens: null });
    const zero = reportOf({ ...REPORTED, reasoningTokens: 0 });

    expect(absent.reasoningTokens).toBeNull();
    expect(absent.reasoningReported).toBe(false);
    expect(zero.reasoningTokens).toBe(0);
    expect(zero.reasoningReported).toBe(true);
    expect(absent.reasoningReported).not.toBe(zero.reasoningReported);
  });

  it('UT-AIG-01 produces no report at all when the provider reported no quantities', () => {
    expect(buildUsageReport(null)).toBeNull();
  });

  it('UT-AIG-01 estimates nothing: no quantity comes from the text or from the caller', () => {
    const source = readFileSync(join(SOURCE_ROOT, 'ai', 'usage-report.ts'), 'utf8');

    for (const forbidden of ['content', 'text', 'length', 'prompt', 'message']) {
      expect(source.toLowerCase()).not.toContain(forbidden);
    }
  });

  it('UT-AIG-01 carries no wire field name and no provider structure', () => {
    const source = readFileSync(join(SOURCE_ROOT, 'ai', 'usage-report.ts'), 'utf8').toLowerCase();

    for (const forbidden of [
      'prompt_tokens',
      'completion_tokens',
      'cached_tokens',
      'reasoning_tokens',
    ]) {
      expect(source).not.toContain(forbidden);
    }
  });

  it('UT-AIG-01 produces a report that cannot be changed afterwards', () => {
    const report = reportOf(REPORTED);

    expect(Object.isFrozen(report)).toBe(true);
    const mutable = report as unknown as { freshInputTokens: number };
    expect(() => {
      mutable.freshInputTokens = 1;
    }).toThrow(TypeError);
    expect(report.freshInputTokens).toBe(600);
  });
});
