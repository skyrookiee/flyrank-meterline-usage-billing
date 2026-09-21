import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { PaymentDouble } from '../helpers/payment-double';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                               
  
                                                                                           
                                                                                          
                                                      
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PASSWORD = 'correct horse battery staple';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

interface SessionBody {
  readonly accessToken: string;
  readonly user: { readonly id: string };
  readonly tenant: { readonly id: string };
}

interface IssueBody {
  readonly id: string;
  readonly status: string;
  readonly adopted: boolean;
  readonly planCode?: string;
}

describe('the repair of a discrepancy', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let provider: PaymentDouble;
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
        PAYMENT_PROVIDER: 'standin',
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

    provider = new PaymentDouble();
    provider.install();

    session = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'reconciliation@example.com', password: PASSWORD, tenantName: 'Repair Co' })
    ).body as SessionBody;

    await application.query(
      `UPDATE subscriptions SET provider_customer_id = 'cus_meterline_double_0001',
              provider_subscription_id = 'sub_meterline_double_0001'
        WHERE tenant_id = $1`,
      [session.tenant.id],
    );
  }, 600_000);

  afterAll(async () => {
    provider?.restore();
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('REC-01 closes an issue and says why', async () => {
    const issue = await issueOf('plan_mismatch');

    const answer = await request(server)
      .post(`/v1/reconciliation/${issue}/acknowledge`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ reason: 'the customer was moved by hand' });
    const body = answer.body as IssueBody;

    console.log('the acknowledgement', answer.status, JSON.stringify(body));

    expect(answer.status).toBe(200);
    expect(body.status).toBe('resolved');

    const listed = await request(server)
      .get('/v1/reconciliation')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const items = (listed.body as { items: readonly { id: string; status: string }[] }).items;

    expect(items.find((item) => item.id === issue)?.status).toBe('resolved');
  });

  it('REC-01 refuses an acknowledgement without a reason', async () => {
    const issue = await issueOf('plan_mismatch');

    const answer = await request(server)
      .post(`/v1/reconciliation/${issue}/acknowledge`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({});

    console.log('the answer of an acknowledgement without a reason', answer.status);

    expect(answer.status).toBe(400);
  });

  it('REC-01 refuses an issue that belongs to another tenant', async () => {
    const other = (
      await request(server).post('/v1/auth/register').send({
        email: 'reconciliation-two@example.com',
        password: PASSWORD,
        tenantName: 'Other Co',
      })
    ).body as SessionBody;

    const issue = await issueOf('plan_mismatch');

    const answer = await request(server)
      .post(`/v1/reconciliation/${issue}/acknowledge`)
      .set('Authorization', `Bearer ${other.accessToken}`)
      .send({ reason: 'not my issue' });

    console.log('the answer of another tenant', answer.status);

    expect(answer.status).toBe(404);
  });

  it('REC-01 adopts the provider view and records the plan change', async () => {
    const issue = await issueOf('plan_mismatch');

    const answer = await request(server)
      .post(`/v1/reconciliation/${issue}/adopt-provider`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('Idempotency-Key', 'adopt-1')
      .send({ reason: 'the provider is right and the mirror is stale' });
    const body = answer.body as IssueBody;

    console.log('the adoption', answer.status, JSON.stringify(body));

    expect(answer.status).toBe(200);
    expect(body.adopted).toBe(true);
    expect(body.planCode).toBe('pro');

    const subscription = (
      await request(server)
        .get('/v1/billing/subscription')
        .set('Authorization', `Bearer ${session.accessToken}`)
    ).body as { planCode: string; status: string };

    console.log('the subscription after the adoption', JSON.stringify(subscription));

    expect(subscription.planCode).toBe('pro');

    const changes = await application.query(
      'SELECT plan_from, plan_to FROM plan_changes WHERE tenant_id = $1',
      [session.tenant.id],
    );

    expect(changes.rows).toHaveLength(1);
    expect(changes.rows[0]?.['plan_from']).toBe('free');
    expect(changes.rows[0]?.['plan_to']).toBe('pro');
  });

  it('REC-01 refuses an adoption without an idempotency key', async () => {
    const issue = await issueOf('plan_mismatch');

    const answer = await request(server)
      .post(`/v1/reconciliation/${issue}/adopt-provider`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ reason: 'a repair without a key' });

    console.log('the answer of an adoption without a key', answer.status);

    expect(answer.status).toBe(400);
  });

  it('REC-01 repairs an issue once', async () => {
    const issue = await issueOf('plan_mismatch');

    await request(server)
      .post(`/v1/reconciliation/${issue}/adopt-provider`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('Idempotency-Key', 'adopt-2')
      .send({ reason: 'the provider is right' });

    const again = await request(server)
      .post(`/v1/reconciliation/${issue}/adopt-provider`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('Idempotency-Key', 'adopt-2')
      .send({ reason: 'the provider is right' });
    const body = again.body as IssueBody;

    console.log('the second adoption', again.status, JSON.stringify(body));

    expect(again.status).toBe(200);
    expect(body.adopted).toBe(false);

    const changes = await application.query(
      'SELECT plan_from, plan_to FROM plan_changes WHERE tenant_id = $1',
      [session.tenant.id],
    );

    expect(changes.rows).toHaveLength(1);
  });

  it('REC-01 audits every repair', async () => {
    const answer = await request(server)
      .get('/v1/audit')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as { items: readonly { action: string }[] };

    console.log(
      'the audit',
      body.items.map((item) => item.action),
    );

    expect(body.items.some((item) => item.action === 'reconciliation.acknowledged')).toBe(true);
    expect(body.items.some((item) => item.action === 'reconciliation.provider_adopted')).toBe(true);
  });

                                                                                 
  async function issueOf(type: string): Promise<string> {
    const created = await application.query(
      `INSERT INTO reconciliation_issues (tenant_id, issue_type, expected_state, actual_state, status)
       VALUES ($1, $2, '{"planCode":"free"}'::jsonb, '{"planCode":"pro"}'::jsonb, 'open')
       RETURNING id`,
      [session.tenant.id, type],
    );
    return String(created.rows[0]?.['id']);
  }
});
