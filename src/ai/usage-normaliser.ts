import type { ProviderSurface, ProviderUsageSection } from './provider-adapter';
import { buildUsageReport } from './usage-report';
import type { CanonicalUsageReport } from './usage-report';

   
                        
  
                                                                                           
                                                                                               
                                                                                                
  
                                                                                              
                                                                                            
                                                                              
  
                                                                                             
                                                                                               
                                   
   

                                      
export type UsageRejectionReason =
  | 'missing-value'
  | 'invalid-value'
  | 'cached-above-input'
  | 'reasoning-above-output'
  | 'total-mismatch';

                                                             
export interface UnusableUsageReport {
  readonly accepted: false;
                                  
  readonly reason: UsageRejectionReason;
                                                                 
  readonly detail: string;
}

                                                       
export interface MappedUsageReport {
  readonly accepted: true;
  readonly report: CanonicalUsageReport;
}

export type UsageNormalisation = MappedUsageReport | UnusableUsageReport;

interface SurfaceCounts {
  readonly input: unknown;
  readonly output: unknown;
  readonly total: unknown;
  readonly cached: unknown;
  readonly reasoning: unknown;
}

   
                                                                            
  
                                                                                      
                                                                 
   
export function normaliseUsage(
  section: ProviderUsageSection | null,
  surface: ProviderSurface,
): UsageNormalisation {
  if (section === null) {
    return refusal('missing-value', 'the provider reported no usage section');
  }

  const counts = readCounts(surface, section);

  if (counts.input === undefined) {
    return refusal('missing-value', 'the provider reported no input token count');
  }
  const input = wholeCount(counts.input);
  if (input === null) {
    return refusal(
      'invalid-value',
      `the reported input token count is not a whole number of tokens: ${describeValue(counts.input)}`,
    );
  }

  const reportedCached = counts.cached === undefined ? 0 : counts.cached;
  const cached = wholeCount(reportedCached);
  if (cached === null) {
    return refusal(
      'invalid-value',
      `the reported cached input token count is not a whole number of tokens: ${describeValue(reportedCached)}`,
    );
  }
  if (cached > input) {
    return refusal(
      'cached-above-input',
      `the reported cached input count ${cached} is above the reported input count ${input}`,
    );
  }

  if (counts.output === undefined) {
    return refusal('missing-value', 'the provider reported no output token count');
  }
  const output = wholeCount(counts.output);
  if (output === null) {
    return refusal(
      'invalid-value',
      `the reported output token count is not a whole number of tokens: ${describeValue(counts.output)}`,
    );
  }

  let reasoning: number | null = null;
  if (counts.reasoning !== undefined) {
    const value = wholeCount(counts.reasoning);
    if (value === null) {
      return refusal(
        'invalid-value',
        `the reported reasoning token count is not a whole number of tokens: ${describeValue(counts.reasoning)}`,
      );
    }
    reasoning = value;
  }
  if (reasoning !== null && reasoning > output) {
    return refusal(
      'reasoning-above-output',
      `the reported reasoning count ${reasoning} is above the reported output count ${output}`,
    );
  }

  if (counts.total !== undefined) {
    const total = wholeCount(counts.total);
    if (total === null) {
      return refusal(
        'invalid-value',
        `the reported total token count is not a whole number of tokens: ${describeValue(counts.total)}`,
      );
    }
    if (total !== input + output) {
      return refusal(
        'total-mismatch',
        `the reported total ${total} is not the reported input count ${input} plus the reported output count ${output}`,
      );
    }
  }

  const report = buildUsageReport({
    inputTokens: input,
    cachedInputTokens: cached,
    outputTokens: output,
    reasoningTokens: reasoning,
  });
  if (report === null) {
    return refusal('missing-value', 'the provider reported no usage section');
  }
  return { accepted: true, report };
}

   
                                                            
  
                                                                                            
                                                                                       
                                                                            
   
function readCounts(surface: ProviderSurface, section: ProviderUsageSection): SurfaceCounts {
  if (surface === 'responses') {
    return {
      input: section['input_tokens'],
      output: section['output_tokens'],
      total: section['total_tokens'],
      cached: detailCount(section['input_tokens_details'], 'cached_tokens'),
      reasoning: detailCount(section['output_tokens_details'], 'reasoning_tokens'),
    };
  }

  return {
    input: section['prompt_tokens'],
    output: section['completion_tokens'],
    total: section['total_tokens'],
    cached: detailCount(section['prompt_tokens_details'], 'cached_tokens'),
    reasoning: undefined,
  };
}

                                                                                         
function detailCount(detail: unknown, key: string): unknown {
  if (!isRecord(detail)) {
    return undefined;
  }
  return detail[key];
}

                                                                       
function wholeCount(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    return null;
  }
  return value;
}

function refusal(reason: UsageRejectionReason, detail: string): UnusableUsageReport {
  return { accepted: false, reason, detail };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

                                                                                     
function describeValue(value: unknown): string {
  if (typeof value === 'number') {
    return String(value);
  }
  if (typeof value === 'string') {
    return `'${value}'`;
  }
  if (value === null) {
    return 'null';
  }
  return typeof value;
}
