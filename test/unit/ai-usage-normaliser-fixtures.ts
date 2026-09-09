   
                                                                  
  
                                                                                  
   

import { join } from 'node:path';
import { normaliseUsage } from '../../src/ai/usage-normaliser';
import type { ProviderSurface } from '../../src/ai/provider-adapter';
import type { ProviderUsageSection } from '../../src/ai/provider-adapter';

   
                        
  
                                                                                              
                                                             
   

export const projectRoot = join(__dirname, '..', '..');

export const RESPONSES_SECTION: ProviderUsageSection = {
  input_tokens: 1240,
  output_tokens: 312,
  total_tokens: 1552,
  input_tokens_details: { cached_tokens: 640 },
  output_tokens_details: { reasoning_tokens: 118 },
};

                                                                               
export const CHAT_SECTION: ProviderUsageSection = {
  prompt_tokens: 1240,
  completion_tokens: 312,
  total_tokens: 1552,
  prompt_tokens_details: { cached_tokens: 640 },
};

                                                                             
export function accepted(
  section: ProviderUsageSection | null,
  surface: ProviderSurface,
): ReturnType<typeof normaliseUsage> & { readonly accepted: true } {
  const outcome = normaliseUsage(section, surface);
  if (!outcome.accepted) {
    throw new Error(`the report was refused: ${outcome.detail}`);
  }
  return outcome;
}

                                                                             
export function refused(
  section: ProviderUsageSection | null,
  surface: ProviderSurface,
): ReturnType<typeof normaliseUsage> & { readonly accepted: false } {
  const outcome = normaliseUsage(section, surface);
  if (outcome.accepted) {
    throw new Error('the report was accepted');
  }
  return outcome;
}
