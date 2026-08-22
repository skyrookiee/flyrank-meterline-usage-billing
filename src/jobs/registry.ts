import type { ReadLayer } from '../database/read-layer';
import type { UsageLedger } from '../metering/usage-ledger';
import type { Job } from './job-runner';
import type { RollupStore } from './rollup-store';
import { currentPeriodOf, ROLLUP_EVERY_MS, UsageRollupJob } from './usage-rollup';

   
                                
  
                                                                                             
                                                                                                
                                                                 
   

export interface JobDefinition {
  readonly job: Job;
                                                   
  readonly everyMs: number;
}

                                                       
export function jobDefinitions(
  reads: ReadLayer,
  ledger: UsageLedger,
  store: RollupStore,
): JobDefinition[] {
  return [
    {
      job: new UsageRollupJob(store, ledger, (tenantId) => currentPeriodOf(reads, tenantId)),
      everyMs: ROLLUP_EVERY_MS,
    },
  ];
}
