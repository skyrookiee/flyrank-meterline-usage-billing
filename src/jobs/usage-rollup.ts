import type { DimensionUsage } from '../metering/usage-ledger';
import type { UsageAggregate } from '../reporting/usage-report';
import { summarise } from '../reporting/usage-report';

   
                                
  
                                                                                               
                                                                                               
                                                                                       
   

export interface RollupRow {
  readonly dimension: string;
  readonly quantity: number;
                                              
  readonly costNano: number;
}

   
                                                                                   
  
                                                                                                
                                                                  
   
const AGGREGATE_PARTS = {
  api_call: (aggregate: UsageAggregate) => aggregate.apiCall,
  ai_token: (aggregate: UsageAggregate) => aggregate.aiToken,
} as const;

   
                                                   
  
                                                                                                
                                                                          
   
export function materialisationOf(rows: readonly DimensionUsage[]): RollupRow[] {
  const aggregate = summarise(rows);
  const materialised: RollupRow[] = [];

  for (const dimension of Object.keys(AGGREGATE_PARTS) as (keyof typeof AGGREGATE_PARTS)[]) {
    if (!rows.some((row) => row.dimension === dimension)) {
      continue;
    }
    const part = AGGREGATE_PARTS[dimension](aggregate);
    materialised.push({ dimension, quantity: part.used, costNano: part.costNano });
  }

  return materialised;
}

   
                                                        
  
                                                                                                  
                                                                                                
                              
   
export function storedEquals(stored: readonly RollupRow[], aggregate: UsageAggregate): boolean {
  for (const [dimension, pick] of Object.entries(AGGREGATE_PARTS)) {
    const part = pick(aggregate);
    const row = stored.find((candidate) => candidate.dimension === dimension);
    if ((row?.quantity ?? 0) !== part.used || (row?.costNano ?? 0) !== part.costNano) {
      return false;
    }
  }
  return true;
}
