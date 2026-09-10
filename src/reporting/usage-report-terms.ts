   
                                            
  
                                                                                     
                                                                                     
                                                                                   
               
   

import { renderUsd } from '../costing/cost-engine';
import type { PlanTerms } from '../costing/plan-catalogue';
import { MAX_EXACT_INTEGER } from '../database/exact-integer';
import { multiplyExact } from '../database/exact-integer';
import type { ReadColumn } from '../database/row-mapper';
import type { ReadValues } from '../database/row-mapper';
import { ServiceError } from '../errors/service-error';
import type { DimensionUsage } from '../metering/usage-ledger';
import { remainingAllowance } from '../quota/admission';
import type { SubscriptionState } from '../quota/subscription';
import { percentUsed } from './report-envelope';

import type {
  BudgetReport,
  DimensionReport,
  PeriodBounds,
  PeriodResolution,
  UsageAggregate,
} from './usage-report-types';

export const PERIOD_COLUMNS = [
  { name: 'period_start', kind: 'timestamp' },
  { name: 'period_end', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;

   
                           
  
                                                                                              
                                                                                                 
                                                                                          
   
export function dimensionReport(used: number, limit: number, costNano: number): DimensionReport {
  return {
    used,
    limit,
    remaining: remainingAllowance(limit, used),
    percentUsed: percentUsed(used, limit),
    costNano,
    costUsd: renderUsd(costNano),
    overageNano: 0,
    overageUsd: renderUsd(0),
  };
}

   
                               
  
                                                                                                 
                                                                                                
                                                                                        
   
export function budgetReport(limitNano: number, usedNano: number): BudgetReport {
  const remainingNano = remainingAllowance(limitNano, usedNano);
  return {
    limitNano,
    limitUsd: renderUsd(limitNano),
    usedNano,
    usedUsd: renderUsd(usedNano),
    remainingNano,
    remainingUsd: renderUsd(remainingNano),
    percentUsed: percentUsed(usedNano, limitNano),
  };
}

   
                                     
  
                                                                                                
                                                                                            
                                                            
   
export function summarise(rows: readonly DimensionUsage[]): UsageAggregate {
  let apiCallUsed = 0;
  let apiCallCost = 0;
  let aiTokenUsed = 0;
  let aiTokenCost = 0;

  for (const row of rows) {
    if (row.dimension === 'api_call') {
      apiCallUsed += row.quantity;
      apiCallCost += row.costNano;
    } else if (row.dimension === 'ai_token') {
      aiTokenUsed += row.quantity;
      aiTokenCost += row.costNano;
    }
  }

  return {
    apiCall: { used: apiCallUsed, costNano: apiCallCost },
    aiToken: { used: aiTokenUsed, costNano: aiTokenCost },
    totalCostNano: apiCallCost + aiTokenCost,
  };
}

   
                              
  
                                                                                          
                                                                                             
                                                                                                 
                                                                                                
              
   
export function resolvePeriod(
  requested: unknown,
  current: PeriodBounds | undefined,
  held: readonly PeriodBounds[],
): PeriodResolution {
  if (current === undefined) {
    return { kind: 'unknown' };
  }
  if (requested === undefined || requested === 'current') {
    return { kind: 'resolved', period: current };
  }
  if (typeof requested !== 'string' || !INSTANT.test(requested)) {
    return { kind: 'invalid' };
  }

  const start = new Date(requested);
  if (Number.isNaN(start.getTime())) {
    return { kind: 'invalid' };
  }

  const match = held.find((period) => period.start.getTime() === start.getTime());
  if (match !== undefined) {
    return { kind: 'resolved', period: match };
  }
  if (current.start.getTime() === start.getTime()) {
    return { kind: 'resolved', period: current };
  }
  return { kind: 'unknown' };
}

   
                                                 
  
                                                                                        
                                                                                          
                                                                                        
                                                           
   
export function additionalCharges(totals: UsageAggregate, plan: PlanTerms): number {
  const apiPrice = plan.overagePrices['api_call'];
  const tokenPrice = plan.overagePrices['ai_token'];

  const apiBeyond =
    apiPrice === undefined
      ? 0
      : multiplyExact(
          Math.max(0, totals.apiCall.used - plan.apiCallLimit),
          apiPrice,
          'overage_cost_nano',
        );
  const tokenBeyond =
    tokenPrice === undefined
      ? 0
      : multiplyExact(
          Math.max(0, totals.aiToken.used - plan.aiTokenLimit),
          tokenPrice,
          'overage_cost_nano',
        );

  return apiBeyond + tokenBeyond;
}

   
                                                                  
  
                                                                                     
                                                      
   
export function additionalChargesOf(
  totals: UsageAggregate,
  plan: PlanTerms,
  dimension: string,
): number {
  const price = plan.overagePrices[dimension];
  if (price === undefined) {
    return 0;
  }
  const used = dimension === 'api_call' ? totals.apiCall.used : totals.aiToken.used;
  const limit = dimension === 'api_call' ? plan.apiCallLimit : plan.aiTokenLimit;
  return multiplyExact(Math.max(0, used - limit), price, 'overage_cost_nano');
}

   
                                        
  
                                                                                              
                                                                                                
                                                                               
  
                                                                                              
                                                                                           
                                                                                            
         
  
                                                                                            
                                                                                        
  
                                                                                                
                                                                                               
   
export function projectCost(costNano: number, periodMs: number, elapsedMs: number): number {
  if (costNano <= 0 || elapsedMs <= 0 || periodMs <= 0) {
    return 0;
  }

  const projected = (BigInt(costNano) * BigInt(periodMs)) / BigInt(elapsedMs);
  if (projected > BigInt(MAX_EXACT_INTEGER)) {
    return MAX_EXACT_INTEGER;
  }

  return Number(projected);
}

                                                          
export function elapsedOf(period: PeriodBounds, now: Date): number {
  const periodMs = period.end.getTime() - period.start.getTime();
  return Math.min(periodMs, Math.max(0, now.getTime() - period.start.getTime()));
}

                                     
export function boundsOf(subscription: SubscriptionState): PeriodBounds {
  return { start: subscription.periodStart, end: subscription.periodEnd };
}

export function toPeriod(values: ReadValues<typeof PERIOD_COLUMNS>): PeriodBounds {
  return { start: values.period_start, end: values.period_end };
}

                                                          
export function invalidPeriod(): ServiceError {
  return new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
    fields: [{ field: 'period', reason: 'The period is not the start of a period.' }],
  });
}

                                                        
export function unknownPeriod(): ServiceError {
  return new ServiceError('NOT_FOUND', 'The period was not found.');
}
