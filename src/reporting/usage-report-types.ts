   
                                 
  
                                                                                    
                                                                                   
                                                                       
   

                                                           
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
