import type { ReadLayer } from '../database/read-layer';
import type { UsageLedger } from '../metering/usage-ledger';
import type { UsageAdjustments } from '../metering/usage-adjustments';
import type { Job } from './job-runner';
import type { PaymentProviderPort } from '../payments/payment-port';
import type { ReconciliationStore } from './reconciliation-store';
import type { RollupStore } from './rollup-store';
import {
  RECONCILIATION_EVERY_MS,
  SubscriptionReconciliationJob,
} from './subscription-reconciliation';
import { currentPeriodOf, ROLLUP_EVERY_MS, UsageRollupJob } from './usage-rollup';
import type { InvoiceFinalizeJob } from './invoice-finalize';
import type { RetentionSweepJob } from './retention-sweep';
import type { OutboxDispatchJob } from './outbox-dispatch';
import type { UsageReservationSweepJob } from './usage-reservation-sweep';

                                                         
export const INVOICE_EVERY_MS = 60 * 60 * 1000;

                                                             
export const RETENTION_EVERY_MS = 24 * 60 * 60 * 1000;

                                                    
export const OUTBOX_EVERY_MS = 30 * 1000;

                                                                            
export const RESERVATION_SWEEP_EVERY_MS = 60 * 1000;

   
                                
  
                                                                                             
                                                                                                
                                                                 
   

export interface JobDefinition {
  readonly job: Job;
                                                   
  readonly everyMs: number;
}

export const JOB_DEFINITIONS = 'JOB_DEFINITIONS';

                                                       
export function jobDefinitions(
  reads: ReadLayer,
  ledger: UsageLedger,
  adjustments: UsageAdjustments,
  store: RollupStore,
  reconciliation: ReconciliationStore,
  payments: PaymentProviderPort,
  invoices: InvoiceFinalizeJob,
  retention: RetentionSweepJob,
  outbox: OutboxDispatchJob,
  reservations: UsageReservationSweepJob,
): JobDefinition[] {
  return [
    {
      job: new UsageRollupJob(
        store,
        ledger,
        (tenantId) => currentPeriodOf(reads, tenantId),
        adjustments,
      ),
      everyMs: ROLLUP_EVERY_MS,
    },
    {
      job: new SubscriptionReconciliationJob(payments, reconciliation),
      everyMs: RECONCILIATION_EVERY_MS,
    },
    {
      job: invoices,
      everyMs: INVOICE_EVERY_MS,
    },
    {
      job: retention,
      everyMs: RETENTION_EVERY_MS,
    },
    {
      job: outbox,
      everyMs: OUTBOX_EVERY_MS,
    },
    {
      job: reservations,
      everyMs: RESERVATION_SWEEP_EVERY_MS,
    },
  ];
}
