import { renderUsd } from '../costing/cost-engine';
import type { ReportLinks } from './report-envelope';
import type { UsageReportBody } from './usage-report-types';

   
                                            
  
                                                                                      
                                                                                          
                                                                                        
                                                                        
  
                                                                                      
                                                                                       
                                                                                     
   

                            
export interface ReportDay {
                                  
  readonly day: string;
                                         
  readonly apiCallQuantity: number;
                                                    
  readonly apiCallCostNano: number;
                                         
  readonly aiTokenQuantity: number;
                                                    
  readonly aiTokenCostNano: number;
                                                 
  readonly costNano: number;
  readonly costUsd: string;
}

export interface ReportDimensionView {
                                                       
  readonly used: number;
  readonly limit: number;
                                                                                      
  readonly remaining: number;
                                                                                         
  readonly percentUsed: number;
                                                  
  readonly costNano: number;
  readonly costUsd: string;
                                                                    
  readonly overageNano: number;
  readonly overageUsd: string;
                                                                               
  readonly days: readonly number[];
}

export interface ReportTotalsView {
  readonly costNano: number;
  readonly costUsd: string;
  readonly overageNano: number;
  readonly overageUsd: string;
  readonly currency: string;
}

export interface ReportBudgetView {
  readonly limitNano: number;
  readonly limitUsd: string;
  readonly usedNano: number;
  readonly usedUsd: string;
  readonly remainingNano: number;
  readonly remainingUsd: string;
  readonly percentUsed: number;
}

export interface UsageReportView {
  readonly schemaVersion: string;
  readonly documentType: 'usage-report';
  readonly period: { readonly start: string; readonly end: string; readonly code: string };
  readonly tenant: { readonly id: string; readonly name: string; readonly currency: string };
  readonly plan: { readonly code: string; readonly name: string; readonly pricingVersion: string };
  readonly dimensions: {
    readonly apiCall: ReportDimensionView;
    readonly aiToken: ReportDimensionView;
  };
  readonly days: readonly ReportDay[];
  readonly totals: ReportTotalsView;
  readonly projection: {
    readonly projectedNano: number | null;
    readonly projectedUsd: string | null;
    readonly basis: string;
  };
  readonly budget: ReportBudgetView;
  readonly links: ReportLinks;
}

   
                          
  
                                                                                       
                                                                                         
                          
   
export function usageReportView(
  body: UsageReportBody,
  days: readonly ReportDay[],
): UsageReportView {
  const series = seriesOf(body, days);

  return {
    schemaVersion: body.schemaVersion,
    documentType: 'usage-report',
    period: body.period,
    tenant: body.tenant,
    plan: body.plan,
    dimensions: {
      apiCall: dimensionOf(
        body.dimensions.apiCall,
        series.map((day) => day.apiCallQuantity),
      ),
      aiToken: dimensionOf(
        body.dimensions.aiToken,
        series.map((day) => day.aiTokenQuantity),
      ),
    },
    days: series,
    totals: {
      costNano: body.totals.costNano,
      costUsd: body.totals.costUsd,
      overageNano: body.totals.overageNano,
      overageUsd: body.totals.overageUsd,
      currency: body.totals.currency,
    },
    projection: {
      projectedNano: body.projection.projectedNano,
      projectedUsd: body.projection.projectedUsd,
      basis: body.projection.basis,
    },
    budget: {
      limitNano: body.budget.limitNano,
      limitUsd: body.budget.limitUsd,
      usedNano: body.budget.usedNano,
      usedUsd: body.budget.usedUsd,
      remainingNano: body.budget.remainingNano,
      remainingUsd: body.budget.remainingUsd,
      percentUsed: body.budget.percentUsed,
    },
    links: body.links,
  };

                                                                            
  function seriesOf(report: UsageReportBody, given: readonly ReportDay[]): readonly ReportDay[] {
    const known = new Map(given.map((day) => [day.day, day]));
    const series: ReportDay[] = [];

    for (const day of daysOf(report.period)) {
      series.push(known.get(day) ?? emptyDay(day));
    }

    for (const day of given) {
      if (!series.some((entry) => entry.day === day.day)) {
        series.push(day);
      }
    }

    return series;
  }
}

function dimensionOf(
  dimension: UsageReportBody['dimensions']['apiCall'],
  days: readonly number[],
): ReportDimensionView {
  return {
    used: dimension.used,
    limit: dimension.limit,
    remaining: dimension.remaining,
    percentUsed: dimension.percentUsed,
    costNano: dimension.costNano,
    costUsd: dimension.costUsd,
    overageNano: dimension.overageNano,
    overageUsd: dimension.overageUsd,
    days,
  };
}

                                                               
function emptyDay(day: string): ReportDay {
  return {
    day,
    apiCallQuantity: 0,
    apiCallCostNano: 0,
    aiTokenQuantity: 0,
    aiTokenCostNano: 0,
    costNano: 0,
    costUsd: renderUsd(0),
  };
}

   
                        
  
                                                                                    
                                                                                      
   
export function daysOf(period: {
  readonly start: string;
  readonly end: string;
}): readonly string[] {
  const start = Date.parse(period.start);
  const end = Date.parse(period.end);

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return [];
  }

  const days: string[] = [];
  for (let at = start; at < end; at += 86_400_000) {
    days.push(new Date(at).toISOString().slice(0, 10));
  }
  return days;
}
