import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { InvoiceService } from '../../src/invoicing/invoice-service';
import { InvoiceStore } from '../../src/invoicing/invoice-store';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import { TenantStateReader } from '../../src/identity/tenant-state';
import { UsageLedger } from '../../src/metering/usage-ledger';
import { UsageAdjustments } from '../../src/metering/usage-adjustments';
import { CreditNotes } from '../../src/invoicing/credit-notes';
import { SYSTEM_CLOCK } from '../../src/clock';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { MIGRATIONS } from './usage-rollup-fixtures';

   
                                 
  
                                                                                        
                                                                                          
                                                                                  
   

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

describe('the corrections on an invoice', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let service: InvoiceService;
  let tenantId: string;
  let eventId: string;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

    const reads = new ReadLayer(application);
    const ledger = new UsageLedger(application, reads, SYSTEM_CLOCK);
    service = new InvoiceService(
      new InvoiceStore(application, reads),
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
    );

    const tenant = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      ['Correction Co', 'correction-co'],
    );
    tenantId = String(tenant.rows[0]?.['id']);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', $2, $3)`,
      [tenantId, PERIOD_START, PERIOD_END],
    );

    const event = await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       VALUES ($1, 'correction-1', 'fingerprint-correction-1', 'api_call', 'api_call',
               3, 6000000, $2, $3, null, '"{}"'::jsonb, 'internal', 'v1', now())
       RETURNING id`,
      [tenantId, PERIOD_START, PERIOD_END],
    );
    eventId = String(event.rows[0]?.['id']);
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('INV-02 bills the event alone when there is no correction', async () => {
    const invoice = await service.finalize(tenantId, PERIOD_START);

    console.log('the invoice without a correction', invoice.lines.length, invoice.totals.totalNano);

    expect(invoice.lines).toHaveLength(1);
    expect(invoice.lines[0]?.kind).toBe('event');
    expect(invoice.totals.totalNano).toBe(6_000_000);
  });

  it('INV-02 cannot change an invoice that is already finalized', async () => {
    const before = await service.read(
      tenantId,
      (await service.list(tenantId, {}))[0]?.number ?? '',
    );

    const adjustments = new UsageAdjustments(application, new ReadLayer(application));
    await adjustments.record(tenantId, {
      eventId,
      quantityDelta: -1,
      costNanoDelta: -2_000_000,
      reason: 'the request was billed twice',
      actorId: null,
    });

    const after = await service.read(tenantId, before.number);

    console.log('the invoice before', before.totals.totalNano, 'and after', after.totals.totalNano);

    expect(after.totals.totalNano).toBe(before.totals.totalNano);
  });

  it('INV-02 bills a correction as a line of its own', async () => {
    const tenant = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      ['Rebate Co', 'rebate-co'],
    );
    const second = String(tenant.rows[0]?.['id']);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', $2, $3)`,
      [second, PERIOD_START, PERIOD_END],
    );
    const event = await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       VALUES ($1, 'correction-2', 'fingerprint-correction-2', 'api_call', 'api_call',
               3, 6000000, $2, $3, null, '"{}"'::jsonb, 'internal', 'v1', now())
       RETURNING id`,
      [second, PERIOD_START, PERIOD_END],
    );

    const adjustments = new UsageAdjustments(application, new ReadLayer(application));
    await adjustments.record(second, {
      eventId: String(event.rows[0]?.['id']),
      quantityDelta: -1,
      costNanoDelta: -2_000_000,
      reason: 'the request was billed twice',
      actorId: null,
    });

    const invoice = await service.finalize(second, PERIOD_START);

    console.log('the invoice with a correction', JSON.stringify(invoice.lines));

    expect(invoice.lines).toHaveLength(2);
    expect(invoice.lines[0]?.kind).toBe('event');
    expect(invoice.lines[1]?.kind).toBe('adjustment');
    expect(invoice.lines[1]?.quantity).toBe(-1);
    expect(invoice.lines[1]?.costNano).toBe(-2_000_000);
    expect(invoice.lines[1]?.description).toContain('the request was billed twice');
    expect(invoice.totals.totalNano).toBe(4_000_000);
    expect(invoice.verification.lineSumNano).toBe(4_000_000);
    expect(invoice.dimensions.apiCall.used).toBe(2);
  });
});
