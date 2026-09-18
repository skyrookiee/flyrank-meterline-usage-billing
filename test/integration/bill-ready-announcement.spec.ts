import { InvoiceFinalizeJob } from '../../src/jobs/invoice-finalize';
import { InvoiceService } from '../../src/invoicing/invoice-service';
import { InvoiceStore } from '../../src/invoicing/invoice-store';
import { InvoiceNoticeStore } from '../../src/invoicing/invoice-notice';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import { TenantStateReader } from '../../src/identity/tenant-state';
import { UsageLedger } from '../../src/metering/usage-ledger';
import { UsageAdjustments } from '../../src/metering/usage-adjustments';
import { CreditNotes } from '../../src/invoicing/credit-notes';
import { AuditStore } from '../../src/operations/audit-store';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { MIGRATIONS } from './usage-rollup-fixtures';

   
                                            
  
                                                                                   
                                                                                         
                                                                             
   

const TENANT = '00000000-0000-4000-8000-0000000000f0';
const PERIOD_START = new Date('2026-09-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-10-01T00:00:00.000Z');

describe('the month is announced when it is billed', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let job: InvoiceFinalizeJob;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

    const reads = new ReadLayer(application);
    const ledger = new UsageLedger(application, reads, { now: () => new Date() });
    const store = new InvoiceStore(application, reads);

    job = new InvoiceFinalizeJob(
      store,
      new InvoiceService(
        store,
        reads,
        ledger,
        new PlanCatalogue(reads),
        new TenantStateReader(application, reads),
        {
          invoiceCurrency: 'USD',
          invoiceDueDays: 30,
          companyName: 'Meterline',
          companyAddress: [],
        } as never,
        new UsageAdjustments(application, reads),
        new CreditNotes(application, reads),
        new AuditStore(application, reads),
      ),
      { now: () => new Date('2026-11-01T00:00:00.000Z') },
      new InvoiceNoticeStore(application),
    );

    await application.query(
      "INSERT INTO tenants (id, name, slug, status) VALUES ($1, 'Announced Co', 'announced-co', 'active')",
      [TENANT],
    );
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', $2, $3)`,
      [TENANT, PERIOD_START, PERIOD_END],
    );
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       VALUES ($1, 'announced-1', 'fingerprint-announced-1', 'api_call', 'api_call', 3, 6000000,
               $2, $3, null, '"{}"'::jsonb, 'internal', 'v1', $4)`,
      [TENANT, PERIOD_START, PERIOD_END, new Date('2026-09-04T09:00:00.000Z')],
    );
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-RPT-09 bills the month and announces it', async () => {
    await job.body();

    const invoices = await application.query(
      'SELECT number, total_nano FROM invoices WHERE tenant_id = $1',
      [TENANT],
    );
    const alerts = await application.query(
      "SELECT alert_type, message FROM alerts WHERE tenant_id = $1 AND alert_type = 'invoice_ready'",
      [TENANT],
    );
    const messages = await application.query(
      "SELECT kind, payload FROM outbox WHERE tenant_id = $1 AND kind = 'invoice_ready'",
      [TENANT],
    );

    console.log('the invoice', invoices.rows[0]);
    console.log('the alert', alerts.rows[0]);
    console.log('the message', messages.rows[0]);

    expect(invoices.rows).toHaveLength(1);
    expect(alerts.rows).toHaveLength(1);
    expect(messages.rows).toHaveLength(1);

    const payload = messages.rows[0]?.['payload'] as Record<string, unknown>;
    expect(payload['invoice']).toBe(invoices.rows[0]?.['number']);
    expect(payload['amountUsd']).toBe('0.006000');
    expect(payload['statement']).toBe('/v1/statements?period=2026-09');
  });

  it('IT-RPT-09 announces the month once', async () => {
    await job.body();

    const alerts = await application.query(
      "SELECT count(*) AS total FROM alerts WHERE tenant_id = $1 AND alert_type = 'invoice_ready'",
      [TENANT],
    );
    const messages = await application.query(
      "SELECT count(*) AS total FROM outbox WHERE tenant_id = $1 AND kind = 'invoice_ready'",
      [TENANT],
    );
    const invoices = await application.query(
      'SELECT count(*) AS total FROM invoices WHERE tenant_id = $1',
      [TENANT],
    );

    console.log('the notices', alerts.rows[0], 'the messages', messages.rows[0]);

    expect(Number(alerts.rows[0]?.['total'])).toBe(1);
    expect(Number(messages.rows[0]?.['total'])).toBe(1);
    expect(Number(invoices.rows[0]?.['total'])).toBe(1);
  });
});
