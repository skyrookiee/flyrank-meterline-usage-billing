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
                                                
  readonly overageTokens: number;
                                                                 
  readonly overageNano: number;
}

   
                                             
  
                                                                                         
                                                                                            
   
export interface OverageTerms {
                                                                 
  readonly price: number;
                                                                           
  readonly covered: number;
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

   
                                     
  
                                                                                           
                                                                  
  
                                                                                             
                                                                    
   
export function costApiCalls(calls: number, prices: PriceSet, overage?: OverageTerms): Cost {
  if (!isWholeNumber(calls)) {
    throw new InconsistentUsageDetail('the number of calls is not a whole number of calls');
  }

  const covered = overage === undefined ? calls : Math.min(calls, Math.max(0, overage.covered));
  const beyond = calls - covered;
  const costNano =
    multiplyExact(covered, prices.apiCall, 'cost_nano') +
    multiplyExact(beyond, overage?.price ?? 0, 'cost_nano');

  if (!Number.isSafeInteger(costNano)) {
    throw new WideIntegerOutOfRange('cost_nano', 'number');
  }

  return {
    costNano,
    pricingVersion: prices.version,
  };
}

   
                                                 
  
                                                                                         
                                                                                              
                                                                                              
                                                               
  
                                                                                              
                                                                                          
                                                                                       
   
export function costAiTokens(
  detail: AiTokenDetail,
  prices: PriceSet,
  overage?: OverageTerms,
): AiCost {
  checkDetail(detail);

  const freshInputTokens = detail.inputTokens - detail.cachedInputTokens;
  const totalTokens = detail.inputTokens + detail.outputTokens;
  const covered =
    overage === undefined ? totalTokens : Math.max(0, Math.min(totalTokens, overage.covered));

  const freshCovered = Math.min(freshInputTokens, covered);
  const cachedCovered = Math.min(detail.cachedInputTokens, covered - freshCovered);
  const outputCovered = Math.min(detail.outputTokens, covered - freshCovered - cachedCovered);

  const freshInputNano = multiplyExact(freshCovered, prices.freshInputToken, 'cost_nano');
  const cachedInputNano = multiplyExact(cachedCovered, prices.cachedInputToken, 'cost_nano');
  const outputNano = multiplyExact(outputCovered, prices.outputToken, 'cost_nano');

  const overageTokens = totalTokens - freshCovered - cachedCovered - outputCovered;
  const overageNano = multiplyExact(overageTokens, overage?.price ?? 0, 'cost_nano');

  const costNano = freshInputNano + cachedInputNano + outputNano + overageNano;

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
      overageTokens,
      overageNano,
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
