   
                                                      
  
                                                                                  
   

import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { ReadLayer } from '../../src/database/read-layer';
import type { AiTokenDetail } from '../../src/costing/cost-engine';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import type { PlanTerms } from '../../src/costing/plan-catalogue';
import type { PriceSet } from '../../src/costing/plan-catalogue';
import type { PublishedPlan } from '../../src/costing/plan-catalogue';

   
                                      
  
                                                                                           
                                                                                       
   

export const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

                                                          
export const FREE_PRICES: PriceSet = {
  apiCall: 2000000,
  freshInputToken: 300,
  cachedInputToken: 30,
  outputToken: 1500,
  version: 'v1',
};

                                                         
export const PRO_PRICES: PriceSet = {
  apiCall: 1000000,
  freshInputToken: 300,
  cachedInputToken: 30,
  outputToken: 1500,
  version: 'v1',
};

                             
export const FREE: PlanTerms = {
  code: 'free',
  name: 'Free',
  apiCallLimit: 1000,
  aiTokenLimit: 100000,
  costBudgetNano: 500000000,
  prices: FREE_PRICES,
  overagePriceNano: null,
  overagePrices: {},
  isActive: true,
};

                            
export const PRO: PlanTerms = {
  code: 'pro',
  name: 'Pro',
  apiCallLimit: 50000,
  aiTokenLimit: 5000000,
  costBudgetNano: 2000000000,
  prices: PRO_PRICES,
  overagePriceNano: null,
  overagePrices: {},
  isActive: true,
};

                                                                                                    
export const DETAIL: AiTokenDetail = {
  inputTokens: 1240,
  cachedInputTokens: 640,
  outputTokens: 312,
  reasoningTokens: 118,
};

export const SEEDED_ROWS: readonly Record<string, unknown>[] = [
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
    overage_price_nano: null,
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
    overage_price_nano: null,
    is_active: true,
  },
];

export async function seededCatalogue(): Promise<PlanTerms[]> {
  const client = catalogueOver(SEEDED_ROWS);

  return new PlanCatalogue(new ReadLayer(client)).all();
}

export async function publishedCatalogue(
  extra: readonly Record<string, unknown>[] = [],
): Promise<PublishedPlan[]> {
  const client = catalogueOver([...extra, ...SEEDED_ROWS]);

  return new PlanCatalogue(new ReadLayer(client)).published();
}

export async function meteredCatalogue(): Promise<PlanTerms[]> {
  const client = catalogueOver(SEEDED_ROWS, OVERAGE_ROWS);

  return new PlanCatalogue(new ReadLayer(client)).all();
}

                                                                                             
export const OVERAGE_ROWS: readonly Record<string, unknown>[] = [
  { plan_code: 'pro', dimension: 'api_call', price_nano: 3000000 },
  { plan_code: 'pro', dimension: 'ai_token', price_nano: 2000 },
];

                                                                             
export function catalogueOver(
  rows: readonly Record<string, unknown>[],
  overageRows: readonly Record<string, unknown>[] = [],
): DatabaseClient {
  const client = new DatabaseClient({
    url: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    maxConnections: 1,
    statementTimeoutMs: 1000,
  });

  jest.spyOn(client, 'query').mockImplementation((text: string) => {
    const answer = text.includes('plan_overage_prices') ? overageRows : rows;
    return Promise.resolve({ rows: [...answer], rowCount: answer.length });
  });

  return client;
}
