import type { AiBreakdown } from '../costing/cost-engine';
import type { PublishedPricing } from '../costing/plan-catalogue';

   
                              
  
                                                                                           
                                                                                         
                                                                                           
   

export interface StatementLine {
  readonly eventId: string;
  readonly dimension: string;
  readonly quantity: number;
                                         
  readonly costNano: number;
  readonly costUsd: string;
  readonly pricingVersion: string;
  readonly createdAt: string;
  readonly breakdown?: AiBreakdown;
}

   
                                            
  
                                                                                           
                                                                       
   
export interface StatementDimension {
  readonly used: number;
  readonly limit: number;
                                                                                      
  readonly remaining: number;
                                                                                         
  readonly percentUsed: number;
                                              
  readonly costNano: number;
  readonly costUsd: string;
                                                               
  readonly overageNano: number;
  readonly overageUsd: string;
}

   
                                   
  
                                                                                           
                                                                                           
                                            
   
export interface StatementCorrection {
  readonly eventId: string;
  readonly dimension: string;
                                            
  readonly quantityDelta: number;
                                                      
  readonly costNanoDelta: number;
  readonly costDeltaUsd: string;
  readonly reason: string;
}

export interface StatementBody {
  readonly schemaVersion: string;
  readonly documentType: string;
  readonly period: { readonly start: string; readonly end: string; readonly code: string };
  readonly tenant: { readonly id: string; readonly name: string; readonly currency: string };
                                                
  readonly plan: { readonly code: string; readonly name: string; readonly pricingVersion: string };
  readonly dimensions: {
    readonly apiCall: StatementDimension;
    readonly aiToken: StatementDimension;
  };
  readonly lines: readonly StatementLine[];
  readonly corrections: readonly StatementCorrection[];
                                                                
  readonly nextCursor?: string;
                                                            
  readonly hasMore: boolean;
                                                        
  readonly totals: {
                                            
    readonly linesNano: number;
    readonly linesUsd: string;
                                                                    
    readonly correctionsNano: number;
    readonly correctionsUsd: string;
                                                      
    readonly costNano: number;
    readonly costUsd: string;
    readonly currency: string;
  };
  readonly pricing: PublishedPricing;
  readonly generatedAt: string;
}

export interface StatementQuery {
                                                                                     
  readonly period?: unknown;
                                                                         
  readonly dimension?: unknown;
                                                     
  readonly limit?: unknown;
                                             
  readonly cursor?: unknown;
}
