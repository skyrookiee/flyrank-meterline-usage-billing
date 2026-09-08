   
                                                          
  
                                                                                   
          
   

import { join } from 'node:path';
import type { ReadColumn } from '../../src/database/row-mapper';

   
                                                    
  
                                                                                          
                                                                                         
                                                                                          
   

export const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');

export const PERIOD_START = '2026-01-01T00:00:00.000Z';
export const PERIOD_END = '2026-02-01T00:00:00.000Z';

export const EVENT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'idempotency_key', kind: 'text' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'quantity', kind: 'integer' },
  { name: 'cost_nano', kind: 'amount' },
  { name: 'pricing_version', kind: 'text' },
] as const satisfies readonly ReadColumn[];

export const ROLLUP_COLUMNS = [
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'quantity', kind: 'integer' },
  { name: 'cost_nano', kind: 'amount' },
] as const satisfies readonly ReadColumn[];

export const SUBSCRIPTION_COLUMNS = [
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'plan_code', kind: 'text' },
] as const satisfies readonly ReadColumn[];

                                                                                           
export const SUBSCRIPTION_WITH_PROVIDER_COLUMNS = [
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'plan_code', kind: 'text' },
  { name: 'provider_subscription_id', kind: 'text' },
] as const satisfies readonly ReadColumn[];

export const PLAN_COLUMNS = [
  { name: 'code', kind: 'text' },
  { name: 'name', kind: 'text' },
  { name: 'monthly_api_call_limit', kind: 'integer' },
  { name: 'monthly_ai_token_limit', kind: 'integer' },
  { name: 'monthly_cost_budget_nano', kind: 'amount' },
  { name: 'pricing_version', kind: 'text' },
] as const satisfies readonly ReadColumn[];

export interface Event {
  readonly id: string;
  readonly tenantId: string;
  readonly key: string;
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly pricingVersion: string;
}
