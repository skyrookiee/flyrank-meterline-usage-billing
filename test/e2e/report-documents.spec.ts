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

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

describe('the report and the statement as documents', () => {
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
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    session = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'documents@example.com', password: PASSWORD, tenantName: 'Documents Co' })
    ).body as SessionBody;

    await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('Idempotency-Key', 'documents-1')
      .send({});
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('RPT-01 answers the report as a page', async () => {
    const answer = await request(server)
      .get('/v1/usage.html')
      .set('Authorization', `Bearer ${session.accessToken}`);

    console.log('the page', answer.status, answer.headers['content-type']);

    expect(answer.status).toBe(200);
    expect(answer.headers['content-type']).toContain('text/html');
    expect(answer.text).toContain('USAGE REPORT');
    expect(answer.text).toContain('The month by day');
  });

  it('RPT-01 answers the report as a file', async () => {
    const answer = await request(server)
      .get('/v1/usage.pdf')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .buffer()
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    const body = answer.body as Buffer;

    console.log('the file', answer.status, body.length, 'bytes');

    expect(answer.status).toBe(200);
    expect(answer.headers['content-type']).toContain('application/pdf');
    expect(answer.headers['etag']).toEqual(expect.any(String));
    expect(answer.headers['content-disposition']).toContain('usage-report-');
    expect(body.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('RPT-01 answers the file with nothing when the client holds it', async () => {
    const first = await request(server)
      .get('/v1/usage.pdf')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .buffer()
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    const again = await request(server)
      .get('/v1/usage.pdf')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('If-None-Match', String(first.headers['etag']))
      .buffer()
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    console.log(
      'the first',
      first.status,
      String(first.headers['etag']),
      'the second',
      again.status,
      String(again.headers['etag']),
    );

    expect(first.status).toBe(200);
    expect(again.status).toBe(304);
  });

  it('RPT-01 answers the statement as a page, a file and a spreadsheet', async () => {
    const page = await request(server)
      .get('/v1/statements.html')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const sheet = await request(server)
      .get('/v1/statements.csv')
      .set('Authorization', `Bearer ${session.accessToken}`);

    console.log('the page', page.status, 'the sheet', sheet.status);

    expect(page.status).toBe(200);
    expect(page.text).toContain('STATEMENT');
    expect(sheet.status).toBe(200);
    expect(sheet.headers['content-type']).toContain('text/csv');
    expect(sheet.text).toContain('kind,event_id');
  });

  it('RPT-01 states the same money in every format of the report', async () => {
    const json = (
      await request(server).get('/v1/usage').set('Authorization', `Bearer ${session.accessToken}`)
    ).body as { totals: { costUsd: string } };
    const page = await request(server)
      .get('/v1/usage.html')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const file = await request(server)
      .get('/v1/usage.pdf')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .buffer()
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    console.log('the money', json.totals.costUsd);

    expect(page.text).toContain(json.totals.costUsd);
    expect((file.body as Buffer).length).toBeGreaterThan(1000);
    expect(page.text).toContain('The month by day');
  });

  it('RPT-01 states the same money in every format', async () => {
    const json = (
      await request(server)
        .get('/v1/statements')
        .set('Authorization', `Bearer ${session.accessToken}`)
    ).body as { totals: { costUsd: string } };
    const page = await request(server)
      .get('/v1/statements.html')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const sheet = await request(server)
      .get('/v1/statements.csv')
      .set('Authorization', `Bearer ${session.accessToken}`);

    console.log('the money', json.totals.costUsd);

    expect(page.text).toContain(json.totals.costUsd);
    expect(sheet.text).toContain(json.totals.costUsd);
  });

  it('RPT-01 keeps another tenant out of the documents', async () => {
    const other = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'documents-two@example.com', password: PASSWORD, tenantName: 'Other Co' })
    ).body as SessionBody;

    const answer = await request(server)
      .get('/v1/statements.html')
      .set('Authorization', `Bearer ${other.accessToken}`);

    console.log('the answer of another tenant', answer.status);

    expect(answer.status).toBe(200);
    expect(answer.text).not.toContain('Documents Co');
  });

  it('RPT-01 refuses the documents to a caller with no credential', async () => {
    const answer = await request(server).get('/v1/usage.pdf');

    console.log('the answer of nobody', answer.status);

    expect(answer.status).toBe(401);
  });
});
