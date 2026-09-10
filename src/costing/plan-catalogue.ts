import type { ReadColumn, ReadValues } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';
import { renderUsd } from './cost-engine';

   
                      
  
                                                                                           
                                                                                               
                                                                                               
                                                
  
                                                                                              
                                                                                               
                                              
   

   
                               
  
                                                                                               
                                 
   
export const BASE_PLAN_CODE = 'free';

   
                               
  
                                                                                                
                                     
   
export const PAID_PLAN_CODE = 'pro';

export interface PriceSet {
                                                
  readonly apiCall: number;
                                                         
  readonly freshInputToken: number;
                                                          
  readonly cachedInputToken: number;
                                                    
  readonly outputToken: number;
  readonly version: string;
}

                                                                                      
export interface PlanTerms {
  readonly code: string;
  readonly name: string;
  readonly apiCallLimit: number;
  readonly aiTokenLimit: number;
                                                                   
  readonly costBudgetNano: number;
  readonly prices: PriceSet;
     
                                                             
    
                                                                                            
                                                    
     
  readonly overagePriceNano: number | null;
     
                                                               
    
                                                                                      
                                                                                     
               
     
  readonly overagePrices: Readonly<Record<string, number>>;
  readonly isActive: boolean;
}

export interface PublishedCatalogue {
                                                        
  readonly plans: readonly PublishedPlan[];
}

export interface PublishedPricing {
  readonly version: string;
                                                
  readonly apiCallNano: number;
                                                         
  readonly freshInputTokenNano: number;
                                                          
  readonly cachedInputTokenNano: number;
                                                    
  readonly outputTokenNano: number;
}

export interface PublishedPlan {
  readonly code: string;
  readonly name: string;
  readonly monthlyApiCallLimit: number;
  readonly monthlyAiTokenLimit: number;
                                                                   
  readonly monthlyCostBudgetNano: number;
                                                                                       
  readonly monthlyCostBudgetUsd: string;
  readonly pricing: PublishedPricing;
}

const PLAN_COLUMNS = [
  { name: 'code', kind: 'text' },
  { name: 'name', kind: 'text' },
  { name: 'monthly_api_call_limit', kind: 'integer' },
  { name: 'monthly_ai_token_limit', kind: 'integer' },
  { name: 'monthly_cost_budget_nano', kind: 'amount' },
  { name: 'api_call_price_nano', kind: 'integer' },
  { name: 'input_token_price_nano', kind: 'integer' },
  { name: 'cached_input_token_price_nano', kind: 'integer' },
  { name: 'output_token_price_nano', kind: 'integer' },
  { name: 'pricing_version', kind: 'text' },
  { name: 'overage_price_nano', kind: 'optional_amount' },
  { name: 'is_active', kind: 'boolean' },
] as const satisfies readonly ReadColumn[];

const OVERAGE_COLUMNS = [
  { name: 'plan_code', kind: 'text' },
  { name: 'dimension', kind: 'text' },
  { name: 'price_nano', kind: 'amount' },
] as const satisfies readonly ReadColumn[];

   
                                                       
  
                                                                                       
                                                                           
   
function legacyOveragePrices(plan: PlanTerms): Record<string, number> {
  if (plan.overagePriceNano === null) {
    return {};
  }
  return { api_call: plan.overagePriceNano, ai_token: plan.overagePriceNano };
}

export class PlanCatalogue {
  constructor(private readonly reads: Pick<ReadLayer, 'catalogue'>) {}

     
                                                  
    
                                                                                              
                                                                                             
                                                                                              
                                          
     
  async all(): Promise<PlanTerms[]> {
    const plans = await this.reads.catalogue(PLAN_COLUMNS, toPlanTerms);
    const prices = await this.overagePrices();
    const withPrices = plans.map((plan) => ({
      ...plan,
      overagePrices: prices[plan.code] ?? legacyOveragePrices(plan),
    }));
    return [...withPrices].sort((left, right) => left.code.localeCompare(right.code));
  }

     
                                                                         
    
                                                                                         
                                                                                           
                                                                           
     
  private async overagePrices(): Promise<Record<string, Record<string, number>>> {
    const rows = await this.reads.catalogue(
      OVERAGE_COLUMNS,
      (values) => ({
        plan: values.plan_code,
        dimension: values.dimension,
        price: values.price_nano,
      }),
      'plan_overage_prices',
    );

    const prices: Record<string, Record<string, number>> = {};
    for (const row of rows) {
      const forPlan = prices[row.plan] ?? {};
      forPlan[row.dimension] = row.price;
      prices[row.plan] = forPlan;
    }
    return prices;
  }

     
                                                    
    
                                                                                                
                                                                                        
                                                                                       
             
     
  async published(): Promise<PublishedPlan[]> {
    const plans = await this.all();
    return plans.filter((plan) => plan.isActive).map(toPublishedPlan);
  }
}

function toPublishedPlan(plan: PlanTerms): PublishedPlan {
  return {
    code: plan.code,
    name: plan.name,
    monthlyApiCallLimit: plan.apiCallLimit,
    monthlyAiTokenLimit: plan.aiTokenLimit,
    monthlyCostBudgetNano: plan.costBudgetNano,
    monthlyCostBudgetUsd: renderUsd(plan.costBudgetNano),
    pricing: publishedPricing(plan.prices),
  };
}

   
                                    
  
                                                                                               
                                                             
   
export function publishedPricing(prices: PriceSet): PublishedPricing {
  return {
    version: prices.version,
    apiCallNano: prices.apiCall,
    freshInputTokenNano: prices.freshInputToken,
    cachedInputTokenNano: prices.cachedInputToken,
    outputTokenNano: prices.outputToken,
  };
}

   
                                              
  
                                                                                         
                                                                                          
                                                               
   
export function planOf(catalogue: readonly PlanTerms[], planCode: string): PlanTerms {
  const plan = catalogue.find((candidate) => candidate.code === planCode);
  if (plan === undefined) {
    throw new ServiceError('INTERNAL_ERROR', 'The plan could not be read.');
  }
  return plan;
}

function toPlanTerms(values: ReadValues<typeof PLAN_COLUMNS>): PlanTerms {
  return {
    code: values.code,
    name: values.name,
    apiCallLimit: values.monthly_api_call_limit,
    aiTokenLimit: values.monthly_ai_token_limit,
    costBudgetNano: values.monthly_cost_budget_nano,
    prices: {
      apiCall: values.api_call_price_nano,
      freshInputToken: values.input_token_price_nano,
      cachedInputToken: values.cached_input_token_price_nano,
      outputToken: values.output_token_price_nano,
      version: values.pricing_version,
    },
    overagePriceNano: values.overage_price_nano,
    overagePrices: {},
    isActive: values.is_active,
  };
}
