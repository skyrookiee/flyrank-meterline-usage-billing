   
                                                    
  
                                                                                     
                                                                                         
               
   

import type { Provider } from '@nestjs/common';
import { JOB_BACKOFF_BASE_MS } from './config/configuration';
import { JOB_BACKOFF_CEILING_MS } from './config/configuration';
import { JOB_MAX_ATTEMPTS } from './config/configuration';
import { DatabaseClient } from './database/database-client';
import { JobRecords } from './jobs/job-records';
import { JobRunner } from './jobs/job-runner';
import { JobScheduler } from './jobs/job-scheduler';
import { DEFAULT_TICK_MS } from './jobs/job-scheduler';
import { jobDefinitions } from './jobs/registry';
import { JOB_DEFINITIONS } from './jobs/registry';
import type { JobDefinition } from './jobs/registry';
import { RollupStore } from './jobs/rollup-store';
import { ReconciliationStore } from './jobs/reconciliation-store';
import { OperatorListing } from './operations/operator-listing';
import { writeLog } from './logging/logger';
import { PostgresJobLock } from './jobs/postgres-job-lock';
import { ReadLayer } from './database/read-layer';
import { UsageLedger } from './metering/usage-ledger';
import { UsageAdjustments } from './metering/usage-adjustments';
import { SERVICE_CONFIGURATION } from './config/configuration';
import type { ServiceConfiguration } from './config/configuration';
import { CLOCK } from './clock';
import type { Clock } from './clock';
import { InvoiceFinalizeJob } from './jobs/invoice-finalize';
import { RetentionSweepJob } from './jobs/retention-sweep';
import { UsageReservationSweepJob } from './jobs/usage-reservation-sweep';
import { UsageReservations } from './metering/usage-reservations';
import { OutboxDispatchJob } from './jobs/outbox-dispatch';
import { OutboxStore } from './jobs/outbox';
import { WebhookOutboxSender } from './jobs/outbox';
import { PAYMENT_PROVIDER } from './payments/payment-port';
import type { PaymentProviderPort } from './payments/payment-port';

   
                                   
  
                                                                                           
                                                                                            
                                
  
                                                            
                                                       
   
export function providers(
  options: { readonly scheduler: boolean } = { scheduler: true },
): Provider[] {
  return [
    {
      provide: JobRecords,
      inject: [DatabaseClient],
      useFactory: (database: DatabaseClient) => new JobRecords(database),
    },
    {
      provide: PostgresJobLock,
      inject: [DatabaseClient],
      useFactory: (database: DatabaseClient) => new PostgresJobLock(database),
    },
    {
      provide: JobRunner,
      inject: [JobRecords, PostgresJobLock],
      useFactory: (records: JobRecords, lock: PostgresJobLock) =>
        new JobRunner(records, lock, {
          maxAttempts: JOB_MAX_ATTEMPTS,
          backoffBaseMs: JOB_BACKOFF_BASE_MS,
          backoffCeilingMs: JOB_BACKOFF_CEILING_MS,
          wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        }),
    },
    {
      provide: RollupStore,
      inject: [DatabaseClient],
      useFactory: (database: DatabaseClient) => new RollupStore(database),
    },
    {
      provide: OperatorListing,
      inject: [DatabaseClient, ReadLayer],
      useFactory: (database: DatabaseClient, reads: ReadLayer) =>
        new OperatorListing(database, reads),
    },
    {
      provide: RetentionSweepJob,
      inject: [DatabaseClient, SERVICE_CONFIGURATION],
      useFactory: (database: DatabaseClient, validated: ServiceConfiguration) =>
        new RetentionSweepJob(database, {
          usageMonths: validated.retentionUsageMonths,
          providerEventDays: validated.retentionProviderEventDays,
          jobRunDays: validated.retentionJobRunDays,
          alertDays: validated.retentionAlertDays,
          checkoutSessionDays: validated.retentionCheckoutSessionDays,
        }),
    },
    {
      provide: OutboxStore,
      inject: [DatabaseClient, CLOCK],
      useFactory: (database: DatabaseClient, clock: Clock) => new OutboxStore(database, clock),
    },
    {
      provide: OutboxDispatchJob,
      inject: [OutboxStore, SERVICE_CONFIGURATION],
      useFactory: (store: OutboxStore, validated: ServiceConfiguration) =>
        new OutboxDispatchJob(
          store,
          validated.alertWebhookUrl === undefined || validated.alertWebhookUrl === ''
            ? undefined
            : new WebhookOutboxSender(
                validated.alertWebhookUrl,
                validated.alertWebhookSecret ?? '',
                validated.alertTimeoutMs,
              ),
        ),
    },
    {
      provide: UsageReservationSweepJob,
      inject: [UsageReservations],
      useFactory: (reservations: UsageReservations) => new UsageReservationSweepJob(reservations),
    },
    {
      provide: JOB_DEFINITIONS,
      inject: [
        ReadLayer,
        UsageLedger,
        UsageAdjustments,
        RollupStore,
        ReconciliationStore,
        PAYMENT_PROVIDER,
        InvoiceFinalizeJob,
        RetentionSweepJob,
        OutboxDispatchJob,
        UsageReservationSweepJob,
      ],
      useFactory: (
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
      ) =>
        jobDefinitions(
          reads,
          ledger,
          adjustments,
          store,
          reconciliation,
          payments,
          invoices,
          retention,
          outbox,
          reservations,
        ),
    },
    {
      provide: ReconciliationStore,
      inject: [DatabaseClient, ReadLayer],
      useFactory: (database: DatabaseClient, reads: ReadLayer) =>
        new ReconciliationStore(database, reads),
    },
    ...(options.scheduler ? [schedulerProvider()] : []),
  ];
}

   
                 
  
                                                                                       
                                                                                      
   
function schedulerProvider(): Provider {
  return {
    provide: JobScheduler,
    inject: [JobRunner, JOB_DEFINITIONS],
    useFactory: (runner: JobRunner, definitions: readonly JobDefinition[]) => {
      const scheduler = new JobScheduler(runner, {
        tickMs: DEFAULT_TICK_MS,
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        report: (event, detail) => writeLog('info', event, detail),
      });
      for (const definition of definitions) {
        scheduler.register(definition);
      }
      return scheduler;
    },
  };
}
