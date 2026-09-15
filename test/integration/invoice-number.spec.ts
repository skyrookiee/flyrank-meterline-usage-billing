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

describe('the number an invoice carries', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let service: InvoiceService;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

    const reads = new ReadLayer(application);
    service = new InvoiceService(
      new InvoiceStore(application, reads),
      reads,
      new UsageLedger(application, reads, SYSTEM_CLOCK),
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
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('INV-03 numbers the invoices of two customers whose names shorten alike', async () => {
    const first = await tenant('Acme Holdings Limited');
    const second = await tenant('Acme Holdings Limited Liability');

    const one = await service.finalize(first, PERIOD_START);
    const two = await service.finalize(second, PERIOD_START);

    console.log('the two numbers', one.number, two.number);

    expect(one.number).not.toBe(two.number);
    expect(one.number).toMatch(/^INV-2026-10-ACMEHOLD-\d{3}$/);
    expect(two.number).toMatch(/^INV-2026-10-ACMEHOLD-\d{3}$/);
  });

  it('INV-03 never issues a number that has been issued', async () => {
    const third = await tenant('Acme Holdings Limited');
    const fourth = await tenant('Acme Holdings Two');

    const numbers = [
      (await service.finalize(third, PERIOD_START)).number,
      (await service.finalize(fourth, PERIOD_START)).number,
    ];

    const rows = await application.query('SELECT count(*) AS total FROM invoices');

    console.log('the numbers', numbers, 'and the invoices', rows.rows[0]?.['total']);

    expect(new Set(numbers).size).toBe(2);
    expect(Number(rows.rows[0]?.['total'])).toBe(4);
  });

  async function tenant(name: string): Promise<string> {
    const created = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`],
    );
    const id = String(created.rows[0]?.['id']);

    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', $2, $3)`,
      [id, PERIOD_START, PERIOD_END],
    );
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       VALUES ($1, $2, $3, 'api_call', 'api_call', 1, 2000000, $4, $5, null, '"{}"'::jsonb,
               'internal', 'v1', now())`,
      [id, `number-${id}`, `fingerprint-${id}`, PERIOD_START, PERIOD_END],
    );

    return id;
  }
});
