   
                                                    
  
                                                                                      
                                                     
   

import { join } from 'node:path';

   
                                                                                      
  
                                                                                           
                                                                                            
                                                                                              
                                                                       
   

export const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');

export const PLAN_CHANGES_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'plan_from', type: 'text', nullable: 'NO', default: null },
  { name: 'plan_to', type: 'text', nullable: 'NO', default: null },
  { name: 'effective_at', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'period_start', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'period_end', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'recorded_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
];

export const PLANS_COLUMNS = [
  { name: 'code', type: 'text', nullable: 'NO', default: null },
  { name: 'name', type: 'text', nullable: 'NO', default: null },
  { name: 'monthly_api_call_limit', type: 'int4', nullable: 'NO', default: null },
  { name: 'monthly_ai_token_limit', type: 'int8', nullable: 'NO', default: null },
  { name: 'monthly_cost_budget_nano', type: 'int8', nullable: 'NO', default: null },
  { name: 'api_call_price_nano', type: 'int4', nullable: 'NO', default: null },
  { name: 'input_token_price_nano', type: 'int4', nullable: 'NO', default: null },
  { name: 'cached_input_token_price_nano', type: 'int4', nullable: 'NO', default: null },
  { name: 'output_token_price_nano', type: 'int4', nullable: 'NO', default: null },
  { name: 'pricing_version', type: 'text', nullable: 'NO', default: null },
  { name: 'is_active', type: 'bool', nullable: 'NO', default: 'true' },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'overage_price_nano', type: 'int8', nullable: 'YES', default: null },
];

export const SUBSCRIPTIONS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'plan_code', type: 'text', nullable: 'NO', default: null },
  { name: 'status', type: 'subscription_status', nullable: 'NO', default: 'active' },
  { name: 'provider', type: 'text', nullable: 'NO', default: 'stripe' },
  { name: 'provider_customer_id', type: 'text', nullable: 'YES', default: null },
  { name: 'provider_subscription_id', type: 'text', nullable: 'YES', default: null },
  { name: 'current_period_start', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'current_period_end', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'cancel_at_period_end', type: 'bool', nullable: 'NO', default: 'false' },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'updated_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'last_provider_event_at', type: 'timestamptz', nullable: 'YES', default: null },
  { name: 'last_provider_event_id', type: 'text', nullable: 'YES', default: null },
];

export const USAGE_EVENTS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'idempotency_key', type: 'text', nullable: 'NO', default: null },
  { name: 'request_fingerprint', type: 'text', nullable: 'NO', default: null },
  { name: 'usage_dimension', type: 'usage_dimension', nullable: 'NO', default: null },
  { name: 'usage_type', type: 'usage_type', nullable: 'NO', default: null },
  { name: 'quantity', type: 'int8', nullable: 'NO', default: null },
  { name: 'cost_nano', type: 'int8', nullable: 'NO', default: null },
  { name: 'period_start', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'period_end', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'usage_detail', type: 'jsonb', nullable: 'YES', default: null },
  { name: 'response_snapshot', type: 'jsonb', nullable: 'NO', default: null },
  { name: 'provider', type: 'text', nullable: 'NO', default: null },
  { name: 'provider_request_id', type: 'text', nullable: 'YES', default: null },
  { name: 'pricing_version', type: 'text', nullable: 'NO', default: null },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
];

export const USAGE_ROLLUPS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'period_start', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'period_end', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'usage_dimension', type: 'usage_dimension', nullable: 'NO', default: null },
  { name: 'quantity', type: 'int8', nullable: 'NO', default: null },
  { name: 'cost_nano', type: 'int8', nullable: 'NO', default: null },
  { name: 'computed_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
];

export interface Refusal {
  readonly code: string;
  readonly constraint: string | undefined;
  readonly message: string;
}

                                                      
export const FREE_PLAN = {
  code: 'free',
  name: 'Free',
  monthly_api_call_limit: 1000,
  monthly_ai_token_limit: 100000,
  monthly_cost_budget_nano: 500000000,
  api_call_price_nano: 2000000,
  input_token_price_nano: 300,
  cached_input_token_price_nano: 30,
  output_token_price_nano: 1500,
  pricing_version: 'v1',
};

export const PERIOD_START = '2026-01-01T00:00:00.000Z';
export const PERIOD_END = '2026-02-01T00:00:00.000Z';

                                                               
