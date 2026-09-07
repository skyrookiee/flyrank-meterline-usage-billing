   
                                
  
                                                                                       
                                                                                        
                                                                     
   

import type { UsageDimension } from '../errors/catalogue';

export interface EventPeriod {
  readonly start: Date;
  readonly end: Date;
}

export interface EventRequest {
  readonly tenantId: string;
  readonly idempotencyKey: string;
  readonly requestFingerprint: string;
  readonly costNano: number;
  readonly pricingVersion: string;
  readonly dimension: UsageDimension;
  readonly quantity: number;
  readonly provider: string;
                                                                     
  readonly providerRequestId: string | null;
  readonly usageDetail: Record<string, unknown> | null;
}

export interface EventValues {
  readonly usageDimension: string;
  readonly usageType: string;
  readonly quantity: number;
  readonly provider: string;
  readonly providerRequestId: string | null;
  readonly pricingVersion: string;
  readonly usageDetail: Record<string, unknown> | null;
  readonly periodStart: Date;
  readonly periodEnd: Date;
}

export interface EventIdentity {
  readonly id: string;
  readonly createdAt: Date;
}

export interface UsageEvent {
  readonly id: string;
  readonly tenantId: string;
  readonly idempotencyKey: string;
  readonly requestFingerprint: string;
  readonly usageDimension: string;
  readonly usageType: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly usageDetail: Record<string, unknown> | null;
  readonly responseSnapshot: string;
  readonly provider: string;
  readonly providerRequestId: string | null;
  readonly pricingVersion: string;
  readonly createdAt: Date;
}

export type WriteOutcome =
  | { readonly outcome: 'inserted'; readonly event: UsageEvent }
  | { readonly outcome: 'already present'; readonly event: UsageEvent };

export interface UsageTotals {
  readonly quantity: number;
  readonly costNano: number;
}

export interface DimensionUsage extends UsageTotals {
  readonly dimension: string;
}
