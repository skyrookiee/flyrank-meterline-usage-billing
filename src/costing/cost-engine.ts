import { multiplyExact, WideIntegerOutOfRange } from '../database/exact-integer';
import type { PriceSet } from './plan-catalogue';

   
                   
  
                                                                                              
                                                                                               
                                                                                          
                                                                                              
                   
  
                                                                                           
                                                                                               
                                                                                              
                                                                                          
                                            
   

                                                    
export const NANO_USD_PER_USD = 1_000_000_000;

                                                                                
const NANO_PER_MICRO_USD = 1000;

                                                                               
const HALF_MICRO_USD = 500;

export interface Cost {
                                             
  readonly costNano: number;
  readonly pricingVersion: string;
}

export interface AiBreakdown {
                                                                                                  
  readonly freshInputTokens: number;
                                             
  readonly freshInputNano: number;
  readonly cachedInputTokens: number;
                                     
  readonly cachedInputNano: number;
                                                            
  readonly outputTokens: number;
                                     
  readonly outputNano: number;
}

export interface AiCost extends Cost {
  readonly breakdown: AiBreakdown;
}

export interface AiTokenDetail {
                                                      
  readonly inputTokens: number;
                                           
  readonly cachedInputTokens: number;
                                                          
  readonly outputTokens: number;
                                                               
  readonly reasoningTokens?: number;
}

                                            
export class InconsistentUsageDetail extends Error {
  constructor(readonly reason: string) {
    super(`The usage detail is inconsistent and cannot be priced: ${reason}.`);
    this.name = 'InconsistentUsageDetail';
  }
}

   
                                     
  
                                                                                           
                                                                  
   
export function costApiCalls(calls: number, prices: PriceSet): Cost {
  if (!isWholeNumber(calls)) {
    throw new InconsistentUsageDetail('the number of calls is not a whole number of calls');
  }

  return {
    costNano: multiplyExact(calls, prices.apiCall, 'cost_nano'),
    pricingVersion: prices.version,
  };
}

   
                                                 
  
                                                                                         
                                                                                              
                                                                                              
                                                               
   
export function costAiTokens(detail: AiTokenDetail, prices: PriceSet): AiCost {
  checkDetail(detail);

  const freshInputTokens = detail.inputTokens - detail.cachedInputTokens;
  const freshInputNano = multiplyExact(freshInputTokens, prices.freshInputToken, 'cost_nano');
  const cachedInputNano = multiplyExact(
    detail.cachedInputTokens,
    prices.cachedInputToken,
    'cost_nano',
  );
  const outputNano = multiplyExact(detail.outputTokens, prices.outputToken, 'cost_nano');
  const costNano = freshInputNano + cachedInputNano + outputNano;

  if (!Number.isSafeInteger(costNano)) {
    throw new WideIntegerOutOfRange('cost_nano', 'number');
  }

  return {
    costNano,
    pricingVersion: prices.version,
    breakdown: {
      freshInputTokens,
      freshInputNano,
      cachedInputTokens: detail.cachedInputTokens,
      cachedInputNano,
      outputTokens: detail.outputTokens,
      outputNano,
    },
  };
}

   
                                    
  
                                                                                       
                                                                                            
                                                                                         
  
                                                                                                 
                                                                                
   
export function renderUsd(nano: number): string {
  const magnitude = Math.abs(nano);
  const rounded = roundToMicroUsd(magnitude);
  const digits = String(rounded).padStart(10, '0');
  const whole = digits.slice(0, digits.length - 9);
  const fraction = digits.slice(digits.length - 9, digits.length - 3);
  return `${nano < 0 ? '-' : ''}${whole}.${fraction}`;
}

   
                                                               
  
                                                                                            
                                              
   
function roundToMicroUsd(nano: number): number {
  const shifted = nano + HALF_MICRO_USD;
  return shifted - (shifted % NANO_PER_MICRO_USD);
}

   
                                                                 
  
                                                                                          
                                                                                            
                                                                                               
                                                                                           
   
function checkDetail(detail: AiTokenDetail): void {
  if (
    !isWholeNumber(detail.inputTokens) ||
    !isWholeNumber(detail.cachedInputTokens) ||
    !isWholeNumber(detail.outputTokens)
  ) {
    throw new InconsistentUsageDetail('a token count is not a whole number of tokens');
  }
  if (detail.reasoningTokens !== undefined && !isWholeNumber(detail.reasoningTokens)) {
    throw new InconsistentUsageDetail('the reasoning count is not a whole number of tokens');
  }
  if (detail.cachedInputTokens > detail.inputTokens) {
    throw new InconsistentUsageDetail('the cached input count exceeds the input count');
  }
  if (detail.reasoningTokens !== undefined && detail.reasoningTokens > detail.outputTokens) {
    throw new InconsistentUsageDetail('the reasoning count exceeds the output count');
  }
}

                                                                       
function isWholeNumber(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}
