import type { ReadLayer } from '../database/read-layer';
import type { DimensionUsage, UsageLedger } from '../metering/usage-ledger';
import { adjustmentRows } from '../metering/usage-adjustments';
import type { UsageAdjustments } from '../metering/usage-adjustments';
import type { PeriodBounds } from '../reporting/usage-report';
import { summarise } from '../reporting/usage-report';
import type { UsageAggregate } from '../reporting/usage-report';
import { findSubscription } from '../quota/subscription';
import type { Job } from './job-runner';
import type { RollupStore } from './rollup-store';

   
                                
  
                                                                                               
                                                                                               
                                                                                       
   

                                                    
export const ROLLUP_EVERY_MS = 300_000;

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

   
                                                              
  
                                                                                                 
                 
   
export async function currentPeriodOf(
  reads: Pick<ReadLayer, 'list'>,
  tenantId: string,
): Promise<PeriodBounds | undefined> {
  const subscription = await findSubscription(reads, tenantId);
  if (subscription === undefined) {
    return undefined;
  }
  return { start: subscription.periodStart, end: subscription.periodEnd };
}

   
                  
  
                                                                                                 
                                                                                               
                                                                                               
                                                      
   
export class UsageRollupJob implements Job {
  readonly name = 'usage-rollup';

  constructor(
    private readonly store: Pick<RollupStore, 'coverage' | 'write'>,
    private readonly ledger: Pick<UsageLedger, 'periodUsage'>,
    private readonly currentPeriod: (tenantId: string) => Promise<PeriodBounds | undefined>,
    private readonly adjustments?: Pick<UsageAdjustments, 'ofPeriod'>,
  ) {}

     
                                                
    
                                                                                                  
                                                                                               
                                                                                             
     
  async body(): Promise<void> {
    for (const { tenantId, periods } of await this.store.coverage()) {
      for (const period of await this.periodsOf(tenantId, periods)) {
        const rows = await this.ledger.periodUsage(tenantId, period.start);
        const corrections =
          this.adjustments === undefined
            ? []
            : adjustmentRows(await this.adjustments.ofPeriod(tenantId, period.start));
        for (const row of materialisationOf([...rows, ...corrections])) {
          await this.store.write(tenantId, period, row);
        }
      }
    }
  }

     
                                           
    
                                                                                                
                                                                                               
           
     
  private async periodsOf(
    tenantId: string,
    held: readonly PeriodBounds[],
  ): Promise<PeriodBounds[]> {
    const current = await this.currentPeriod(tenantId);
    if (current === undefined) {
      return [...held];
    }
    if (held.some((period) => period.start.getTime() === current.start.getTime())) {
      return [...held];
    }
    return [...held, current];
  }
}
