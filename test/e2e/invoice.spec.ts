import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                          
  
                                                                                       
                                                                                      
                                                                                         
                                     
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PASSWORD = 'correct horse battery staple';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

                                                                     
const FREE_CALL_PRICE = 2_000_000;

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

interface InvoiceBody {
  readonly number: string;
  readonly status: string;
  readonly period: { readonly start: string; readonly end: string; readonly code: string };
  readonly billed: { readonly name: string; readonly email?: string };
  readonly plan: { readonly code: string; readonly pricingVersion: string };
  readonly dimensions: {
    readonly apiCall: { readonly used: number; readonly limit: number; readonly costNano: number };
    readonly aiToken: { readonly used: number; readonly costNano: number };
  };
  readonly lines: readonly {
    readonly eventId: string;
    readonly dimension: string;
    readonly quantity: number;
    readonly costNano: number;
    readonly costUsd: string;
  }[];
  readonly totals: {
    readonly subtotalNano: number;
    readonly subtotalUsd: string;
    readonly overageNano: number;
    readonly taxNano: number;
    readonly totalNano: number;
    readonly totalUsd: string;
    readonly currency: string;
  };
  readonly pricing: { readonly version: string; readonly apiCallNano: number };
  readonly verification: { readonly lineCount: number; readonly lineSumNano: number };
}

describe('the invoice', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let session: SessionBody;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

    const port = await reserveFreePort();
    service = await startService({
      env: {
        JWT_SECRET: SIGNING_SECRET,
        STRIPE_PROTOCOL: 'http',
        PAYMENT_PROVIDER: 'mock',
        STRIPE_HOST: 'localhost',
        STRIPE_PORT: '9100',
        STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
        STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
        STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
        PUBLIC_BASE_URL: 'http://localhost:3200',
        PORT: String(port),
        NODE_ENV: 'test',
        DATABASE_URL: database.url,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: MIGRATIONS,
        COMPANY_NAME: 'Meterline',
        COMPANY_EMAIL: 'billing@meterline.test',
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    session = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'invoice@example.com', password: PASSWORD, tenantName: 'Invoice Co' })
    ).body as SessionBody;

    for (const key of ['invoice-1', 'invoice-2']) {
      await request(server)
        .post('/v1/meter')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .set('Idempotency-Key', key)
        .send({});
    }
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('INV-01 finalizes the month once and bills the lines the ledger holds', async () => {
    const period = await currentPeriod();

    const first = await request(server)
      .post(`/v1/invoices/${encodeURIComponent(period)}/finalize`)
      .set('Authorization', `Bearer ${session.accessToken}`);
    const invoice = first.body as InvoiceBody;

    console.log('the invoice', JSON.stringify(invoice));

    expect(first.status).toBe(200);
    expect(invoice.number).toMatch(/^INV-\d{4}-\d{2}-[A-Z0-9]{1,8}-\d{3}$/);
    expect(invoice.status).toBe('open');
    expect(invoice.lines).toHaveLength(2);
    expect(invoice.totals.subtotalNano).toBe(2 * FREE_CALL_PRICE);
    expect(invoice.totals.totalUsd).toBe('0.004000');
    expect(invoice.totals.currency).toBe('USD');
    expect(invoice.totals.taxNano).toBe(0);
    expect(invoice.verification.lineCount).toBe(2);
    expect(invoice.verification.lineSumNano).toBe(invoice.totals.totalNano);

                                                                               
    const again = await request(server)
      .post(`/v1/invoices/${encodeURIComponent(period)}/finalize`)
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(again.status).toBe(200);
    expect((again.body as InvoiceBody).number).toBe(invoice.number);

    const rows = await application.query('SELECT count(*) AS total FROM invoices');
    expect(Number(rows.rows[0]?.['total'])).toBe(1);
  });

  it('INV-01 states the same money as the report', async () => {
    const period = await currentPeriod();
    const invoice = (
      await request(server)
        .post(`/v1/invoices/${encodeURIComponent(period)}/finalize`)
        .set('Authorization', `Bearer ${session.accessToken}`)
    ).body as InvoiceBody;

    const report = (
      await request(server).get('/v1/usage').set('Authorization', `Bearer ${session.accessToken}`)
    ).body as { readonly totals: { readonly costNano: number; readonly costUsd: string } };

    console.log('the report total', report.totals.costNano, report.totals.costUsd);

    expect(invoice.totals.totalNano).toBe(report.totals.costNano);
    expect(invoice.totals.totalUsd).toBe(report.totals.costUsd);
  });

  it('INV-01 renders the same figures as a page, a PDF and a spreadsheet', async () => {
    const period = await currentPeriod();
    const invoice = (
      await request(server)
        .post(`/v1/invoices/${encodeURIComponent(period)}/finalize`)
        .set('Authorization', `Bearer ${session.accessToken}`)
    ).body as InvoiceBody;

    const page = await request(server)
      .get(`/v1/invoices/${encodeURIComponent(invoice.number)}.html`)
      .set('Authorization', `Bearer ${session.accessToken}`);

    console.log('the page', page.status, String(page.text).slice(0, 200));

    expect(page.status).toBe(200);
    expect(page.text).toContain(invoice.number);
    expect(page.text).toContain(invoice.totals.totalUsd);
    expect(page.text).toContain('Billed to');

    const pdf = (await request(server)
      .get(`/v1/invoices/${encodeURIComponent(invoice.number)}.pdf`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .buffer()
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      })) as { status: number; headers: Record<string, string>; body: Buffer };

    console.log('the pdf', pdf.status, pdf.headers['content-type'], pdf.body.length);

    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.headers['content-disposition']).toContain('attachment');
    expect(pdf.headers['etag']).toEqual(expect.any(String));
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.body.length).toBeGreaterThan(1000);

    const csv = await request(server)
      .get(`/v1/invoices/${encodeURIComponent(invoice.number)}.csv`)
      .set('Authorization', `Bearer ${session.accessToken}`);

    console.log('the csv', csv.text);

    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    const rows = csv.text.trim().split('\r\n');
    expect(rows[0]).toContain('event_id');
    expect(rows).toHaveLength(5);
    expect(rows[3]).toContain('Subtotal of the lines above');
    expect(rows[4]).toContain('Amount due');
    expect(csv.text).toContain(invoice.totals.totalUsd);
  });

  it('INV-01 serves the document again only when it has changed', async () => {
    const period = await currentPeriod();
    const invoice = (
      await request(server)
        .post(`/v1/invoices/${encodeURIComponent(period)}/finalize`)
        .set('Authorization', `Bearer ${session.accessToken}`)
    ).body as InvoiceBody;

    const first = (await request(server)
      .get(`/v1/invoices/${encodeURIComponent(invoice.number)}.pdf`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .buffer()
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      })) as { status: number; headers: Record<string, string>; body: Buffer };

    const again = (await request(server)
      .get(`/v1/invoices/${encodeURIComponent(invoice.number)}.pdf`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('If-None-Match', String(first.headers['etag']))
      .buffer()
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      })) as { status: number };

    console.log('the first', first.status, 'the second', again.status);

    expect(first.status).toBe(200);
    expect(again.status).toBe(304);
  });

  it('INV-01 serves every format of the invoice with a digest', async () => {
    const period = await currentPeriod();
    const invoice = (
      await request(server)
        .post(`/v1/invoices/${encodeURIComponent(period)}/finalize`)
        .set('Authorization', `Bearer ${session.accessToken}`)
    ).body as InvoiceBody;

    for (const format of ['html', 'pdf', 'csv']) {
      const address = `/v1/invoices/${encodeURIComponent(invoice.number)}.${format}`;

      const first = await request(server)
        .get(address)
        .set('Authorization', `Bearer ${session.accessToken}`);
      const again = await request(server)
        .get(address)
        .set('Authorization', `Bearer ${session.accessToken}`)
        .set('If-None-Match', String(first.headers['etag']));

      console.log(
        'the format',
        format,
        'the first',
        first.status,
        'the second',
        again.status,
        'the digest',
        String(first.headers['etag']).slice(0, 12),
      );

      expect(first.status).toBe(200);
      expect(first.headers['etag']).toEqual(expect.any(String));
      expect(first.headers['cache-control']).toBe('private, no-store');
      expect(again.status).toBe(304);
    }
  });

  it('INV-01 keeps another customer out of the invoice', async () => {
    const period = await currentPeriod();
    const invoice = (
      await request(server)
        .post(`/v1/invoices/${encodeURIComponent(period)}/finalize`)
        .set('Authorization', `Bearer ${session.accessToken}`)
    ).body as InvoiceBody;

    const other = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'other-invoice@example.com', password: PASSWORD, tenantName: 'Other Co' })
    ).body as SessionBody;

    const answer = await request(server)
      .get(`/v1/invoices/${encodeURIComponent(invoice.number)}`)
      .set('Authorization', `Bearer ${other.accessToken}`);

    console.log('the answer of another customer', answer.status);

    expect(answer.status).toBe(404);
  });

  it('INV-01 lists the invoices it holds', async () => {
    const answer = await request(server)
      .get('/v1/invoices')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as { readonly items: readonly { readonly number: string }[] };

    console.log('the list', JSON.stringify(body));

    expect(answer.status).toBe(200);
    expect(body.items.length).toBeGreaterThanOrEqual(1);
  });
                                                                         
  async function currentPeriod(): Promise<string> {
    const subscription = (
      await request(server)
        .get('/v1/billing/subscription')
        .set('Authorization', `Bearer ${session.accessToken}`)
    ).body as { readonly currentPeriodStart: string };
    return subscription.currentPeriodStart;
  }
});
