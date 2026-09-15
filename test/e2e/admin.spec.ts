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
  readonly user: { readonly id: string };
  readonly tenant: { readonly id: string };
}

interface AdminState {
  readonly tenantId: string;
  readonly status: string;
  readonly planCode: string;
  readonly reason: string;
}

describe('the platform administration', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let admin: SessionBody;
  let customer: SessionBody;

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

    admin = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'admin@example.com', password: PASSWORD, tenantName: 'Admin Co' })
    ).body as SessionBody;
    customer = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'customer@example.com', password: PASSWORD, tenantName: 'Customer Co' })
    ).body as SessionBody;

                                                                                     
                                        
    await application.query('UPDATE users SET is_platform_admin = true WHERE id = $1', [
      admin.user.id,
    ]);
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('ADM-01 refuses a customer that is not a platform administrator', async () => {
    const answer = await request(server)
      .post(`/v1/admin/tenants/${customer.tenant.id}/suspend`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ reason: 'because I want to' });

    console.log('the answer of a customer', answer.status);

    expect(answer.status).toBe(403);
  });

  it('ADM-01 suspends a tenant and the tenant is not served', async () => {
    const answer = await request(server)
      .post(`/v1/admin/tenants/${customer.tenant.id}/suspend`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ reason: 'the account is being used for abuse' });
    const body = answer.body as AdminState;

    console.log('the suspension', answer.status, JSON.stringify(body));

    expect(answer.status).toBe(201);
    expect(body.status).toBe('suspended');

    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', 'suspended-1')
      .send({});

    console.log('the answer of a suspended tenant', metered.status);

    expect(metered.status).toBe(403);
    expect((metered.body as { error: { code: string } }).error.code).toBe('TENANT_SUSPENDED');
  });

  it('ADM-01 resumes a tenant and the tenant is served again', async () => {
    const answer = await request(server)
      .post(`/v1/admin/tenants/${customer.tenant.id}/resume`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ reason: 'the account has been settled' });
    const body = answer.body as AdminState;

    console.log('the resume', answer.status, JSON.stringify(body));

    expect(answer.status).toBe(201);
    expect(body.status).toBe('active');

    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', 'resumed-1')
      .send({});

    console.log('the answer of a resumed tenant', metered.status);

    expect(metered.status).toBe(201);
  });

  it('ADM-01 moves a tenant onto another plan and records the change', async () => {
    const answer = await request(server)
      .post(`/v1/admin/tenants/${customer.tenant.id}/plan-override`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ planCode: 'pro', reason: 'the customer bought the upgrade by hand' });
    const body = answer.body as AdminState;

    console.log('the plan override', answer.status, JSON.stringify(body));

    expect(answer.status).toBe(201);
    expect(body.planCode).toBe('pro');

    const subscription = (
      await request(server)
        .get('/v1/billing/subscription')
        .set('Authorization', `Bearer ${customer.accessToken}`)
    ).body as { planCode: string };

    expect(subscription.planCode).toBe('pro');

    const changes = await application.query(
      'SELECT plan_from, plan_to FROM plan_changes WHERE tenant_id = $1',
      [customer.tenant.id],
    );

    expect(changes.rows).toHaveLength(1);
    expect(changes.rows[0]?.['plan_to']).toBe('pro');
  });

  it('ADM-01 refuses a plan the service does not publish', async () => {
    const answer = await request(server)
      .post(`/v1/admin/tenants/${customer.tenant.id}/plan-override`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ planCode: 'platinum', reason: 'a plan that does not exist' });

    console.log('the answer of a plan that does not exist', answer.status);

    expect(answer.status).toBe(400);
  });

  it('ADM-01 refuses a tenant that does not exist', async () => {
    const answer = await request(server)
      .post('/v1/admin/tenants/00000000-0000-4000-8000-000000000000/suspend')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ reason: 'a tenant that was never there' });

    console.log('the answer of a tenant that does not exist', answer.status);

    expect(answer.status).toBe(404);
  });

  it('ADM-01 refuses an action without a reason', async () => {
    const answer = await request(server)
      .post(`/v1/admin/tenants/${customer.tenant.id}/suspend`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({});

    console.log('the answer of an action without a reason', answer.status);

    expect(answer.status).toBe(400);
  });

  it('ADM-01 audits every action it takes, in the tenant it was taken for', async () => {
    const answer = await request(server)
      .get('/v1/audit')
      .set('Authorization', `Bearer ${customer.accessToken}`);
    const body = answer.body as {
      items: readonly { action: string; actorType: string; after?: { reason?: string } }[];
    };

    console.log(
      'the audit',
      body.items.map((item) => item.action),
    );

    expect(body.items.some((item) => item.action === 'tenant.suspended')).toBe(true);
    expect(body.items.some((item) => item.action === 'tenant.resumed')).toBe(true);
    expect(body.items.some((item) => item.action === 'tenant.plan_overridden')).toBe(true);
    expect(body.items.every((item) => item.actorType === 'platform_admin')).toBe(true);
    expect(body.items.find((item) => item.action === 'tenant.suspended')?.after?.reason).toBe(
      'the account is being used for abuse',
    );
  });

  it('ADM-01 gives money back with a credit note and does not change the invoice', async () => {
    const invoice = await finalizeOfCustomer();

    const answer = await request(server)
      .post(
        `/v1/admin/tenants/${customer.tenant.id}/invoices/${encodeURIComponent(invoice.number)}/credit`,
      )
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ amountNano: 1_000_000, reason: 'the customer was charged twice' });
    const note = answer.body as {
      number: string;
      invoiceNumber: string;
      amountNano: number;
      amountUsd: string;
    };

    console.log('the credit note', answer.status, JSON.stringify(note));

    expect(answer.status).toBe(201);
    expect(note.amountNano).toBe(1_000_000);
    expect(note.amountUsd).toBe('0.001000');
    expect(note.invoiceNumber).toBe(invoice.number);

    const after = (
      await request(server)
        .get(`/v1/invoices/${encodeURIComponent(invoice.number)}`)
        .set('Authorization', `Bearer ${customer.accessToken}`)
    ).body as {
      totals: { totalNano: number };
      credit: { creditedNano: number; creditedUsd: string; dueNano: number; dueUsd: string };
    };

    console.log('the invoice after the note', JSON.stringify(after.credit));

    expect(after.totals.totalNano).toBe(invoice.totals.totalNano);
    expect(after.credit.creditedNano).toBe(1_000_000);
    expect(after.credit.creditedUsd).toBe('0.001000');
    expect(after.credit.dueNano).toBe(invoice.totals.totalNano - 1_000_000);
  });

  it('ADM-01 refuses a credit note for more than the invoice is worth', async () => {
    const invoice = await finalizeOfCustomer();

    const answer = await request(server)
      .post(
        `/v1/admin/tenants/${customer.tenant.id}/invoices/${encodeURIComponent(invoice.number)}/credit`,
      )
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ amountNano: invoice.totals.totalNano + 1, reason: 'more than the bill' });

    console.log('the answer of a credit for too much', answer.status);

    expect(answer.status).toBe(400);
  });

  it('ADM-01 refuses a credit note from a customer', async () => {
    const invoice = await finalizeOfCustomer();

    const answer = await request(server)
      .post(
        `/v1/admin/tenants/${customer.tenant.id}/invoices/${encodeURIComponent(invoice.number)}/credit`,
      )
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ amountNano: 1_000_000, reason: 'money back please' });

    console.log('the answer of a customer asking for money back', answer.status);

    expect(answer.status).toBe(403);
  });

  it('ADM-01 shows the credit and the amount still due on the page and the file', async () => {
    const invoice = await finalizeOfCustomer();

    const page = await request(server)
      .get(`/v1/invoices/${encodeURIComponent(invoice.number)}.html`)
      .set('Authorization', `Bearer ${customer.accessToken}`);

    console.log('the page', page.status);

    expect(page.status).toBe(200);
    expect(page.text).toContain('Credited');
    expect(page.text).toContain('Still due');
  });

                                                                       
  async function finalizeOfCustomer(): Promise<{
    readonly number: string;
    readonly totals: { readonly totalNano: number };
  }> {
    const subscription = (
      await request(server)
        .get('/v1/billing/subscription')
        .set('Authorization', `Bearer ${customer.accessToken}`)
    ).body as { currentPeriodStart: string };

    const answer = await request(server)
      .post(`/v1/invoices/${encodeURIComponent(subscription.currentPeriodStart)}/finalize`)
      .set('Authorization', `Bearer ${customer.accessToken}`);

    return answer.body as { number: string; totals: { totalNano: number } };
  }
});
