import { InvoiceNoticeStore } from '../../src/invoicing/invoice-notice';
import type { BillNotice } from '../../src/invoicing/invoice-notice';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { MIGRATIONS } from './usage-rollup-fixtures';

   
                                                                
  
                                                                                      
                                
   

const PERIOD = '2026-11';

const TENANTS = {
  a: '00000000-0000-4000-8000-00000000000a',
  b: '00000000-0000-4000-8000-00000000000b',
  c: '00000000-0000-4000-8000-00000000000c',
  d: '00000000-0000-4000-8000-00000000000d',
  e: '00000000-0000-4000-8000-00000000000e',
};

describe('the bill-ready notice', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let notices: InvoiceNoticeStore;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();
    notices = new InvoiceNoticeStore(application);

    for (const [name, identifier] of Object.entries(TENANTS)) {
      await application.query(
        'INSERT INTO tenants (id, name, slug, status) VALUES ($1, $2, $3, $4)',
        [identifier, `Tenant ${name}`, `tenant-${name}`, 'active'],
      );
    }
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-RPT-09 raises the notice and owes the message', async () => {
    const raised = await notices.raise(noticeOf(TENANTS.a, 'INV-2026-11-A-001'));

    console.log('the notice', raised);

    expect(raised).toBe(true);

    const alerts = await application.query(
      'SELECT alert_type, severity, message, dedupe_key FROM alerts WHERE tenant_id = $1',
      [TENANTS.a],
    );
    const messages = await application.query(
      "SELECT kind, payload FROM outbox WHERE tenant_id = $1 AND kind = 'invoice_ready'",
      [TENANTS.a],
    );

    console.log('the alert', alerts.rows[0]);
    console.log('the message', messages.rows[0]);

    expect(alerts.rows).toHaveLength(1);
    expect(alerts.rows[0]?.['alert_type']).toBe('invoice_ready');
    expect(alerts.rows[0]?.['severity']).toBe('info');
    expect(messages.rows).toHaveLength(1);
  });

  it('IT-RPT-09 announces the month once', async () => {
    const notice = noticeOf(TENANTS.b, 'INV-2026-11-B-001');

    const first = await notices.raise(notice);
    const second = await notices.raise(notice);

    console.log('the first', first, 'the second', second);

    expect(first).toBe(true);
    expect(second).toBe(false);

    const messages = await application.query(
      "SELECT count(*) AS total FROM outbox WHERE tenant_id = $1 AND kind = 'invoice_ready'",
      [TENANTS.b],
    );

    expect(Number(messages.rows[0]?.['total'])).toBe(1);
  });

  it('IT-RPT-09 carries the figures and the address of the statement', async () => {
    await notices.raise(noticeOf(TENANTS.c, 'INV-2026-11-C-001'));

    const messages = await application.query(
      "SELECT payload FROM outbox WHERE tenant_id = $1 AND kind = 'invoice_ready'",
      [TENANTS.c],
    );
    const payload = messages.rows[0]?.['payload'] as Record<string, unknown>;

    console.log('the payload', payload);

    expect(payload['invoice']).toBe('INV-2026-11-C-001');
    expect(payload['period']).toBe(PERIOD);
    expect(payload['amountUsd']).toBe('261.674040');
    expect(payload['currency']).toBe('USD');
    expect(payload['statement']).toBe('/v1/statements?period=2026-11');
    expect(payload['invoiceUrl']).toBe('/v1/invoices/INV-2026-11-C-001');
  });

  it('IT-RPT-09 keeps one tenant out of another notice', async () => {
    await notices.raise(noticeOf(TENANTS.d, 'INV-2026-11-D-001'));

    const messages = await application.query(
      "SELECT count(*) AS total FROM outbox WHERE tenant_id = $1 AND kind = 'invoice_ready'",
      [TENANTS.e],
    );

    expect(Number(messages.rows[0]?.['total'])).toBe(0);
  });
});

function noticeOf(tenantId: string, invoiceNumber: string): BillNotice {
  return {
    tenantId,
    invoiceNumber,
    period: PERIOD,
    amountNano: 261_674_040_000,
    currency: 'USD',
    dueAt: new Date('2026-12-31T09:00:00.000Z'),
  };
}
