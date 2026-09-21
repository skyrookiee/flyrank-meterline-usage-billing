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

describe('the dashboard', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let first: SessionBody;
  let second: SessionBody;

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

    first = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'first@example.com', password: PASSWORD, tenantName: 'First Co' })
    ).body as SessionBody;
    second = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'second@example.com', password: PASSWORD, tenantName: 'Second Co' })
    ).body as SessionBody;

    await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${first.accessToken}`)
      .set('Idempotency-Key', 'dashboard-1')
      .send({});

                                                                                     
                                                                                       
                         
    const period = new Date();
    period.setUTCDate(1);
    await request(server)
      .post(`/v1/invoices/${encodeURIComponent(period.toISOString())}/finalize`)
      .set('Authorization', `Bearer ${first.accessToken}`);

    await application.query(
      `INSERT INTO alerts (tenant_id, alert_type, severity, message)
       VALUES ($1, 'quota_threshold', 'warning', '80% of the AI-token allowance used')`,
      [first.tenant.id],
    );
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IN-RPT-10 shows the tenant its own account', async () => {
    const answer = await request(server)
      .get('/v1/dashboard')
      .set('Authorization', `Bearer ${first.accessToken}`);

    console.log('the page', answer.status, answer.text.slice(0, 120));

    expect(answer.status).toBe(200);
    expect(answer.headers['content-type']).toContain('text/html');
    expect(answer.text).toContain('DASHBOARD');
    expect(answer.text).toContain('First Co');
  });

  it('IN-RPT-10 shows the allowance, the cost and the shape of the month', async () => {
    const answer = await request(server)
      .get('/v1/dashboard')
      .set('Authorization', `Bearer ${first.accessToken}`);

    console.log('the page', answer.text.length, 'characters');

    expect(answer.text).toContain('API CALLS');
    expect(answer.text).toContain('AI TOKENS');
    expect(answer.text).toContain('The month by day');
  });

  it('IN-RPT-10 shows the days left, the last bills and the alerts', async () => {
    const answer = await request(server)
      .get('/v1/dashboard')
      .set('Authorization', `Bearer ${first.accessToken}`);

                                                                                      
                                                                         
    console.log('the days left', answer.text.includes('Days left'));

    expect(answer.text).toContain('Days left');
    expect(answer.text).toContain('COST SO FAR');
    expect(answer.text).toContain('Recent bills');
    expect(answer.text).toContain('Alerts');
  });

  it('IN-RPT-10 keeps another tenant out of the page', async () => {
    const answer = await request(server)
      .get('/v1/dashboard')
      .set('Authorization', `Bearer ${second.accessToken}`);

    console.log('the page of the other tenant', answer.status);

    expect(answer.status).toBe(200);
    expect(answer.text).toContain('Second Co');
    expect(answer.text).not.toContain('First Co');
  });

  it('IN-RPT-10 refuses the page to a caller with no credential', async () => {
    const answer = await request(server).get('/v1/dashboard');

    console.log('the answer of nobody', answer.status);

    expect(answer.status).toBe(401);
  });
});
