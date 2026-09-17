   
                             
  
                                                                                         
                                                                                        
                                                                   
   

export type InvoiceState = 'draft' | 'open' | 'paid' | 'void';

export interface InvoiceLine {
  readonly eventId: string;
  readonly kind: 'event' | 'adjustment';
  readonly occurredAt: string;
  readonly dimension: string;
  readonly usageType: string;
  readonly quantity: number;
                                                     
  readonly unitPriceNano: number;
                                         
  readonly costNano: number;
  readonly costUsd: string;
                                                               
  readonly overageNano: number;
  readonly pricingVersion: string;
                                                          
  readonly description: string;
  readonly breakdown?: {
    readonly freshInputTokens: number;
    readonly cachedInputTokens: number;
    readonly outputTokens: number;
    readonly reasoningTokens: number | null;
    readonly freshInputNano: number;
    readonly cachedInputNano: number;
    readonly outputNano: number;
    readonly overageNano: number;
  };
}

export interface InvoiceDimension {
  readonly used: number;
  readonly limit: number;
                                                                                         
  readonly percentUsed: number;
                                              
  readonly costNano: number;
  readonly costUsd: string;
}

export interface InvoiceParty {
  readonly name: string;
  readonly address: readonly string[];
  readonly email?: string;
                                                     
  readonly taxId?: string;
}

export interface InvoiceTotals {
                                            
  readonly subtotalNano: number;
  readonly subtotalUsd: string;
                                                               
  readonly overageNano: number;
  readonly overageUsd: string;
                                                                                       
  readonly taxNano: number;
  readonly taxUsd: string;
                                   
  readonly totalNano: number;
  readonly totalUsd: string;
  readonly currency: string;
}

   
                                          
  
                                                                                       
                                                                                    
                   
   
export interface InvoiceCredit {
                                                                         
  readonly creditedNano: number;
  readonly creditedUsd: string;
                                         
  readonly dueNano: number;
  readonly dueUsd: string;
}

export interface InvoicePricing {
  readonly version: string;
                                                
  readonly apiCallNano: number;
                                                         
  readonly freshInputTokenNano: number;
                                                          
  readonly cachedInputTokenNano: number;
                                                    
  readonly outputTokenNano: number;
                                                                                        
  readonly overageNano: number | null;
}

export interface InvoiceVerification {
  readonly lineCount: number;
                                           
  readonly lineSumNano: number;
  readonly lineSumUsd: string;
                                                   
  readonly totalNano: number;
                                                                
  readonly sha256?: string;
}

   
                                             
  
                                                                                   
                                                                                     
                                                                                   
         
   
export interface InvoiceBreakdown {
  readonly freshInputTokens: number;
  readonly cachedInputTokens: number;
  readonly outputTokens: number;
                                                
  readonly freshInputNano: number;
  readonly freshInputUsd: string;
                                                 
  readonly cachedInputNano: number;
  readonly cachedInputUsd: string;
                                           
  readonly outputNano: number;
  readonly outputUsd: string;
                                                        
  readonly totalNano: number;
  readonly totalUsd: string;
}

export interface InvoiceView {
                                           
  readonly number: string;
  readonly status: InvoiceState;
  readonly period: { readonly start: string; readonly end: string; readonly code: string };
  readonly issuedAt: string;
  readonly dueAt: string;
  readonly billed: InvoiceParty;
                                           
  readonly seller: InvoiceParty;
                                                
  readonly plan: { readonly code: string; readonly name: string; readonly pricingVersion: string };
  readonly dimensions: {
    readonly apiCall: InvoiceDimension;
    readonly aiToken: InvoiceDimension;
  };
  readonly lines: readonly InvoiceLine[];
                                                             
  readonly breakdown: InvoiceBreakdown | null;
  readonly totals: InvoiceTotals;
                                                                       
  readonly credit: InvoiceCredit;
  readonly pricing: InvoicePricing;
  readonly verification: InvoiceVerification;
  readonly note: string;
}

export interface InvoiceQuery {
  readonly period?: unknown;
  readonly status?: unknown;
                                                    
  readonly limit?: unknown;
                                             
  readonly cursor?: unknown;
}
