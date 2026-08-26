import { renderUsd } from '../costing/cost-engine';
import type { PlanCatalogue, PlanTerms } from '../costing/plan-catalogue';
import { planOf } from '../costing/plan-catalogue';
import type { ReadLayer } from '../database/read-layer';
import { MAX_EXACT_INTEGER, multiplyExact } from '../database/exact-integer';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import { ServiceError } from '../errors/service-error';
import type { DimensionUsage, UsageLedger } from '../metering/usage-ledger';
import { remainingAllowance } from '../quota/admission';
import { periodLimits } from '../quota/plan-changes';
import type { SubscriptionState } from '../quota/subscription';
import { findSubscription } from '../quota/subscription';

   
                    
  
                                                                                               
                                                                                                  
                                                                                                 
                            
  
                                                                                                 
                                                               
  
                                                                     
   

                                                           
export interface PeriodBounds {
  readonly start: Date;
  readonly end: Date;
}

export interface DimensionReport {
                                                       
  readonly used: number;
  readonly limit: number;
                                                                                      
  readonly remaining: number;
                                                  
  readonly costNano: number;
                                                                                     
  readonly costUsd: string;
}

export interface BudgetReport {
                                                                 
  readonly limitNano: number;
  readonly limitUsd: string;
                                                     
  readonly usedNano: number;
  readonly usedUsd: string;
                                                                         
  readonly remainingNano: number;
  readonly remainingUsd: string;
}

export interface UsageReportBody {
  readonly period: { readonly start: string; readonly end: string };
                                                    
  readonly plan: { readonly code: string; readonly name: string };
  readonly dimensions: {
    readonly apiCall: DimensionReport;
    readonly aiToken: DimensionReport;
  };
                                                        
  readonly totalCostNano: number;
  readonly totalCostUsd: string;
                                                                    
  readonly overageCostNano: number;
  readonly overageCostUsd: string;
                                                           
  readonly projectedCostNano: number;
  readonly projectedCostUsd: string;
  readonly aiCostBudget: BudgetReport;
}

export interface ReportQuery {
                                                                                     
  readonly period?: unknown;
}

export interface UsageAggregate {
  readonly apiCall: { readonly used: number; readonly costNano: number };
  readonly aiToken: { readonly used: number; readonly costNano: number };
                                                        
  readonly totalCostNano: number;
}

export type PeriodResolution =
  | { readonly kind: 'resolved'; readonly period: PeriodBounds }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'unknown' };

const PERIOD_COLUMNS = [
  { name: 'period_start', kind: 'timestamp' },
  { name: 'period_end', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;

   
                           
  
                                                                                              
                                                                                                 
                                                                                          
   
export function dimensionReport(used: number, limit: number, costNano: number): DimensionReport {
  return {
    used,
    limit,
    remaining: remainingAllowance(limit, used),
    costNano,
    costUsd: renderUsd(costNano),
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

export class UsageReport {
  constructor(
    private readonly reads: ReadLayer,
    private readonly ledger: UsageLedger,
    private readonly catalogue: PlanCatalogue,
  ) {}

     
                                        
    
                                                                                                
                                                         
    
                                                                                          
                                                                   
     
  async report(
    tenantId: string,
    query: ReportQuery,
    now: Date = new Date(),
  ): Promise<UsageReportBody> {
    const subscription = await findSubscription(this.reads, tenantId);
    const resolution = resolvePeriod(
      query.period,
      subscription === undefined ? undefined : boundsOf(subscription),
      await this.heldPeriods(tenantId),
    );

    if (resolution.kind === 'invalid') {
      throw invalidPeriod();
    }
    if (resolution.kind === 'unknown' || subscription === undefined) {
      throw unknownPeriod();
    }

    const period = resolution.period;
    const totals = summarise(await this.ledger.periodUsage(tenantId, period.start));
    const catalogue = await this.catalogue.all();
    const plan = planOf(catalogue, subscription.planCode);
    const limits = await periodLimits(this.reads, tenantId, subscription, plan, catalogue);

    const overageCostNano = additionalCharges(totals, plan);
    const projectedCostNano = projectCost(
      totals.totalCostNano,
      period.end.getTime() - period.start.getTime(),
      elapsedOf(period, now),
    );

    return {
      period: { start: period.start.toISOString(), end: period.end.toISOString() },
      plan: { code: plan.code, name: plan.name },
      dimensions: {
        apiCall: dimensionReport(totals.apiCall.used, limits.apiCall, totals.apiCall.costNano),
        aiToken: dimensionReport(totals.aiToken.used, limits.aiToken, totals.aiToken.costNano),
      },
      totalCostNano: totals.totalCostNano,
      totalCostUsd: renderUsd(totals.totalCostNano),
      overageCostNano,
      overageCostUsd: renderUsd(overageCostNano),
      projectedCostNano,
      projectedCostUsd: renderUsd(projectedCostNano),
      aiCostBudget: budgetReport(plan.costBudgetNano, totals.aiToken.costNano),
    };
  }

     
                                                    
    
                                                                                                
                     
     
  private async heldPeriods(tenantId: string): Promise<PeriodBounds[]> {
    return this.reads.listScoped(
      tenantId,
      'usage_events',
      PERIOD_COLUMNS,
      { groupBy: ['period_start', 'period_end'] },
      toPeriod,
    );
  }
}

   
                                                 
  
                                                                                              
                                                                                          
   
export function additionalCharges(totals: UsageAggregate, plan: PlanTerms): number {
  if (plan.overagePriceNano === null) {
    return 0;
  }

  const beyond =
    Math.max(0, totals.apiCall.used - plan.apiCallLimit) +
    Math.max(0, totals.aiToken.used - plan.aiTokenLimit);

  return multiplyExact(beyond, plan.overagePriceNano, 'overage_cost_nano');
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

                                                          
function elapsedOf(period: PeriodBounds, now: Date): number {
  const periodMs = period.end.getTime() - period.start.getTime();
  return Math.min(periodMs, Math.max(0, now.getTime() - period.start.getTime()));
}

                                     
function boundsOf(subscription: SubscriptionState): PeriodBounds {
  return { start: subscription.periodStart, end: subscription.periodEnd };
}

function toPeriod(values: ReadValues<typeof PERIOD_COLUMNS>): PeriodBounds {
  return { start: values.period_start, end: values.period_end };
}

                                                          
function invalidPeriod(): ServiceError {
  return new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
    fields: [{ field: 'period', reason: 'The period is not the start of a period.' }],
  });
}

                                                        
function unknownPeriod(): ServiceError {
  return new ServiceError('NOT_FOUND', 'The period was not found.');
}
