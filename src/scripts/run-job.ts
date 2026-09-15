import { SYSTEM_CLOCK } from '../clock';
import {
  JOB_BACKOFF_BASE_MS,
  JOB_BACKOFF_CEILING_MS,
  JOB_MAX_ATTEMPTS,
} from '../config/configuration';
import { validateConfiguration } from '../config/validate';
import { DatabaseClient } from '../database/database-client';
import { ReadLayer } from '../database/read-layer';
import { JobRecords } from '../jobs/job-records';
import { JobRunner } from '../jobs/job-runner';
import { jobDefinitions } from '../jobs/registry';
import { PostgresJobLock } from '../jobs/postgres-job-lock';
import { ReconciliationStore } from '../jobs/reconciliation-store';
import { RollupStore } from '../jobs/rollup-store';
import { UsageLedger } from '../metering/usage-ledger';
import { UsageAdjustments } from '../metering/usage-adjustments';
import { paymentProvider } from '../payments/provider-factory';
import { PlanCatalogue } from '../costing/plan-catalogue';
import { TenantStateReader } from '../identity/tenant-state';
import { InvoiceService } from '../invoicing/invoice-service';
import { InvoiceStore } from '../invoicing/invoice-store';
import { CreditNotes } from '../invoicing/credit-notes';
import { InvoiceFinalizeJob } from '../jobs/invoice-finalize';
import { RetentionSweepJob } from '../jobs/retention-sweep';
import { OutboxDispatchJob } from '../jobs/outbox-dispatch';
import { OutboxStore } from '../jobs/outbox';

   
                                                    
  
                                                                                              
                                                                                       
                                                                                              
                                                                                                
                                                 
   
async function main(): Promise<number> {
  const name = process.argv[2];
  if (name === undefined) {
    process.stderr.write('usage: jobs:run <job-name>\n');
    return 1;
  }

  const configuration = validateConfiguration(process.env);
  if (!configuration.ok) {
    for (const problem of configuration.problems) {
      process.stderr.write(`- ${problem.variable}: ${problem.reason}\n`);
    }
    return 1;
  }
  const config = configuration.config;

  const client = new DatabaseClient({
    url: config.databaseUrl.value(),
    maxConnections: 2,
    statementTimeoutMs: config.databaseStatementTimeoutMs,
  });

  try {
    const reads = new ReadLayer(client);
    const invoiceStore = new InvoiceStore(client, reads);
    const invoiceService = new InvoiceService(
      invoiceStore,
      reads,
      new UsageLedger(client, reads, SYSTEM_CLOCK),
      new PlanCatalogue(reads),
      new TenantStateReader(client, reads),
      config,
      new UsageAdjustments(client, reads),
      new CreditNotes(client, reads),
    );
    const definitions = jobDefinitions(
      reads,
      new UsageLedger(client, reads, SYSTEM_CLOCK),
      new UsageAdjustments(client, reads),
      new RollupStore(client),
      new ReconciliationStore(client, reads),
      paymentProvider(config),
      new InvoiceFinalizeJob(invoiceStore, invoiceService, SYSTEM_CLOCK),
      new RetentionSweepJob(client, {
        usageMonths: config.retentionUsageMonths,
        providerEventDays: config.retentionProviderEventDays,
        jobRunDays: config.retentionJobRunDays,
        alertDays: config.retentionAlertDays,
        checkoutSessionDays: config.retentionCheckoutSessionDays,
      }),
      new OutboxDispatchJob(new OutboxStore(client, SYSTEM_CLOCK), undefined),
    );
    const definition = definitions.find((candidate) => candidate.job.name === name);
    if (definition === undefined) {
      const known = definitions.map((candidate) => candidate.job.name).join(', ');
      process.stderr.write(`no job is named '${name}'. The jobs are: ${known}.\n`);
      return 1;
    }

    const runner = new JobRunner(new JobRecords(client), new PostgresJobLock(client), {
      maxAttempts: JOB_MAX_ATTEMPTS,
      backoffBaseMs: JOB_BACKOFF_BASE_MS,
      backoffCeilingMs: JOB_BACKOFF_CEILING_MS,
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    });

    const outcome = await runner.execute(definition.job);
    await report(client, name);
    return outcome === 'succeeded' ? 0 : 1;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  } finally {
    await client.close().catch(() => undefined);
  }
}

                                                                                          
async function report(client: DatabaseClient, name: string): Promise<void> {
  const answer = await client.query(
    `SELECT attempt, status, started_at, finished_at, error_code, error_message
     FROM job_runs
     WHERE job_name = $1
     ORDER BY started_at DESC, attempt DESC
     LIMIT 5`,
    [name],
  );

  for (const row of answer.rows) {
    const code = text(row['error_code']);
    const failure = code === '' ? '' : ` ${code}`;
    process.stdout.write(`attempt ${text(row['attempt'])} ${text(row['status'])}${failure}\n`);
  }
}

function text(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }
  return '';
}

void main().then((code) => {
  process.exitCode = code;
});
