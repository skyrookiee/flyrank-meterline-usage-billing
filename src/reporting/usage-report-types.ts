   
                                 
  
                                                                                       
                                                                                      
                                                                           
   

import type { ReportLinks } from './report-envelope';

                                                           
export interface PeriodBounds {
  readonly start: Date;
  readonly end: Date;
}

export interface DimensionReport {
                                                       
  readonly used: number;
  readonly limit: number;
                                                                                      
  readonly remaining: number;
                                                                                         
  readonly percentUsed: number;
                                                  
  readonly costNano: number;
                                                                                     
  readonly costUsd: string;
                                                                    
  readonly overageNano: number;
  readonly overageUsd: string;
}

export interface BudgetReport {
                                                                 
  readonly limitNano: number;
  readonly limitUsd: string;
                                                     
  readonly usedNano: number;
  readonly usedUsd: string;
                                                                                 
  readonly remainingNano: number;
  readonly remainingUsd: string;
                                                                                      
  readonly percentUsed: number;
}

export interface ReportPeriod {
  readonly start: string;
  readonly end: string;
                                                                    
  readonly code: string;
}

export interface ReportTenant {
                                 
  readonly id: string;
                           
  readonly name: string;
  readonly currency: string;
}

                                                
export interface ReportPlan {
  readonly code: string;
  readonly name: string;
  readonly pricingVersion: string;
}

export interface ReportTotals {
                                                        
  readonly costNano: number;
  readonly costUsd: string;
                                                                    
  readonly overageNano: number;
  readonly overageUsd: string;
                                                           
  readonly projectedNano: number;
  readonly projectedUsd: string;
  readonly currency: string;
}

export interface UsageReportBody {
  readonly schemaVersion: string;
  readonly documentType: string;
  readonly period: ReportPeriod;
  readonly tenant: ReportTenant;
                                                    
  readonly plan: ReportPlan;
  readonly dimensions: {
    readonly apiCall: DimensionReport;
    readonly aiToken: DimensionReport;
  };
  readonly totals: ReportTotals;
  readonly budget: BudgetReport;
  readonly links: ReportLinks;
  readonly generatedAt: string;

                                                   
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
