   
                                                              
  
                                                                                   
          
   

import { join } from 'node:path';

   
                                                               
  
                                                                                                
                                                                                                 
                                                                                                 
                                                                                         
                                    
   

export const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');
export const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

export const OUTPUT_CEILING_TOKENS = 4000;

                                                                 
export const CATALOGUE = [
  {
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
    is_active: true,
  },
  {
    code: 'pro',
    name: 'Pro',
    monthly_api_call_limit: 50000,
    monthly_ai_token_limit: 5000000,
    monthly_cost_budget_nano: 2000000000,
    api_call_price_nano: 1000000,
    input_token_price_nano: 300,
    cached_input_token_price_nano: 30,
    output_token_price_nano: 1500,
    pricing_version: 'v1',
    is_active: true,
  },
] as const;

export interface Plan {
  readonly code: string;
  readonly name: string;
  readonly monthly_api_call_limit: number;
  readonly monthly_ai_token_limit: number;
  readonly monthly_cost_budget_nano: number;
  readonly api_call_price_nano: number;
  readonly input_token_price_nano: number;
  readonly cached_input_token_price_nano: number;
  readonly output_token_price_nano: number;
  readonly pricing_version: string;
  readonly is_active: boolean;
}

export interface Refusal {
  readonly code: string;
  readonly constraint: string | undefined;
  readonly message: string;
}
