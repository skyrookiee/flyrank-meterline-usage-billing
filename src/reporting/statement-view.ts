import { renderUsd } from '../costing/cost-engine';
import type { PublishedPricing } from '../costing/plan-catalogue';
import type { StatementBody, StatementCorrection, StatementLine } from './statement-types';

   
                                         
  
                                                                                        
                                                                                       
                                                                                    
                                            
   

export interface StatementDimensionView {
  readonly used: number;
  readonly limit: number;
                                                                                      
  readonly remaining: number;
                                                                                         
  readonly percentUsed: number;
                                              
  readonly costNano: number;
  readonly costUsd: string;
                                                               
  readonly overageNano: number;
  readonly overageUsd: string;
}

                                                            
export interface StatementTotalsView {
                                          
  readonly linesNano: number;
  readonly linesUsd: string;
                                                                  
  readonly correctionsNano: number;
  readonly correctionsUsd: string;
                                                    
  readonly costNano: number;
  readonly costUsd: string;
  readonly currency: string;
}

export interface StatementView {
  readonly schemaVersion: string;
  readonly documentType: 'statement';
  readonly period: { readonly start: string; readonly end: string; readonly code: string };
  readonly tenant: { readonly id: string; readonly name: string; readonly currency: string };
  readonly plan: { readonly code: string; readonly name: string; readonly pricingVersion: string };
  readonly dimensions: {
    readonly apiCall: StatementDimensionView;
    readonly aiToken: StatementDimensionView;
  };
  readonly lines: readonly StatementLine[];
  readonly corrections: readonly StatementCorrection[];
  readonly totals: StatementTotalsView;
  readonly pricing: PublishedPricing;
}

   
                             
  
                                                                                         
                                                                    
   
export function statementView(body: StatementBody): StatementView {
  const linesNano = body.lines.reduce((total, line) => total + line.costNano, 0);
  const correctionsNano = body.corrections.reduce(
    (total, correction) => total + correction.costNanoDelta,
    0,
  );

  return {
    schemaVersion: body.schemaVersion,
    documentType: 'statement',
    period: body.period,
    tenant: body.tenant,
    plan: body.plan,
    dimensions: {
      apiCall: dimensionOf(body.dimensions.apiCall),
      aiToken: dimensionOf(body.dimensions.aiToken),
    },
    lines: body.lines,
    corrections: body.corrections,
    totals: {
      linesNano,
      linesUsd: renderUsd(linesNano),
      correctionsNano,
      correctionsUsd: renderUsd(correctionsNano),
      costNano: body.totals.costNano,
      costUsd: body.totals.costUsd,
      currency: body.totals.currency,
    },
    pricing: body.pricing,
  };
}

   
                                                     
  
                                                                       
   
function dimensionOf(dimension: StatementBody['dimensions']['apiCall']): StatementDimensionView {
  return {
    used: dimension.used,
    limit: dimension.limit,
    remaining: dimension.remaining,
    percentUsed: dimension.percentUsed,
    costNano: dimension.costNano,
    costUsd: dimension.costUsd,
    overageNano: dimension.overageNano,
    overageUsd: dimension.overageUsd,
  };
}
