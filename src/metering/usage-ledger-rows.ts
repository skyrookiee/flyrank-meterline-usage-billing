   
                           
  
                                                                                 
                                                                                     
                                                                                
                                                          
   

import type { ReadColumn } from '../database/row-mapper';
import type { ReadValues } from '../database/row-mapper';

import type {
  DimensionUsage,
  EventPeriod,
  EventRequest,
  EventValues,
  UsageEvent,
  UsageTotals,
} from './usage-ledger-types';

export const EVENT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'idempotency_key', kind: 'text' },
  { name: 'request_fingerprint', kind: 'text' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'usage_type', kind: 'text' },
  { name: 'quantity', kind: 'integer' },
  { name: 'cost_nano', kind: 'amount' },
  { name: 'period_start', kind: 'timestamp' },
  { name: 'period_end', kind: 'timestamp' },
  { name: 'usage_detail', kind: 'optional_json' },
  { name: 'response_snapshot', kind: 'text' },
  { name: 'provider', kind: 'text' },
  { name: 'provider_request_id', kind: 'optional_text' },
  { name: 'pricing_version', kind: 'text' },
  { name: 'created_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

export const TOTAL_COLUMNS = [
  { name: 'quantity', kind: 'integer', aggregate: 'sum' },
  { name: 'cost_nano', kind: 'amount', aggregate: 'sum' },
] as const satisfies readonly ReadColumn[];

export const DIMENSION_TOTAL_COLUMNS = [
  { name: 'usage_dimension', kind: 'text' },
  { name: 'quantity', kind: 'integer', aggregate: 'sum' },
  { name: 'cost_nano', kind: 'amount', aggregate: 'sum' },
] as const satisfies readonly ReadColumn[];

                                                          
export const PERIOD_COLUMNS = [
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

   
                               
  
                                                                                             
                                                                                                 
                          
   
export function buildEvent(request: EventRequest, period: EventPeriod): EventValues {
  return {
    usageDimension: request.dimension,
    usageType: request.dimension,
    quantity: request.quantity,
    provider: request.provider,
    providerRequestId: request.providerRequestId,
    pricingVersion: request.pricingVersion,
    usageDetail: request.usageDetail,
    periodStart: period.start,
    periodEnd: period.end,
  };
}

   
                                                
  
                                                                                       
                                                                 
   
export function snapshotOf(response: Record<string, unknown>): string {
  return JSON.stringify(response);
}

   
                                      
  
                                                                                          
                                                                                           
                                                                                              
                                                                                           
            
   
export function storedSnapshot(snapshot: string): string {
  return JSON.stringify(snapshot);
}

export function toEvent(values: ReadValues<typeof EVENT_COLUMNS>): UsageEvent {
  return {
    id: values.id,
    tenantId: values.tenant_id,
    idempotencyKey: values.idempotency_key,
    requestFingerprint: values.request_fingerprint,
    usageDimension: values.usage_dimension,
    usageType: values.usage_type,
    quantity: values.quantity,
    costNano: values.cost_nano,
    periodStart: values.period_start,
    periodEnd: values.period_end,
    usageDetail: values.usage_detail,
    responseSnapshot: values.response_snapshot,
    provider: values.provider,
    providerRequestId: values.provider_request_id,
    pricingVersion: values.pricing_version,
    createdAt: values.created_at,
  };
}

export function toTotals(values: ReadValues<typeof TOTAL_COLUMNS>): UsageTotals {
  return { quantity: values.quantity, costNano: values.cost_nano };
}

export function toDimensionUsage(
  values: ReadValues<typeof DIMENSION_TOTAL_COLUMNS>,
): DimensionUsage {
  return {
    dimension: values.usage_dimension,
    quantity: values.quantity,
    costNano: values.cost_nano,
  };
}
