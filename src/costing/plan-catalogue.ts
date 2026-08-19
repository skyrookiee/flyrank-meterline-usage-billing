import type { ReadColumn, ReadValues } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';

   
                      
  
                                                                                           
                                                                                               
                                                                                               
                                                
  
                                                                                              
                                                                                               
                                              
   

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
  readonly isActive: boolean;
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
  { name: 'is_active', kind: 'boolean' },
] as const satisfies readonly ReadColumn[];

export class PlanCatalogue {
  constructor(private readonly reads: Pick<ReadLayer, 'catalogue'>) {}

     
                                                  
    
                                                                                              
                                                                                             
                                                                                              
                                          
     
  async all(): Promise<PlanTerms[]> {
    const plans = await this.reads.catalogue(PLAN_COLUMNS, toPlanTerms);
    return [...plans].sort((left, right) => left.code.localeCompare(right.code));
  }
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
    isActive: values.is_active,
  };
}
