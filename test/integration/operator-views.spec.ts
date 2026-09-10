import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { AccessTokenService } from '../../src/identity/access-token';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { WEBHOOK_SECRET } from '../helpers/signed-event';

   
                                                      
  
                                                                                                
                                                                                               
                                                                        
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PRICE = 'price_local_plan_pro';
const LIFETIME = 86_400;

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

interface JobRunBody {
  readonly id: string;
  readonly jobName: string;
  readonly status: string;
  readonly attempt: number;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly errorCode: string | null;
}

interface ReconciliationIssueBody {
  readonly id: string;
  readonly tenantId: string;
  readonly issueType: string;
  readonly expectedState: Record<string, unknown>;
  readonly actualState: Record<string, unknown>;
  readonly status: string;
  readonly detectedAt: string;
}

interface AlertBody {
  readonly id: string;
  readonly tenantId?: string;
  readonly type: string;
  readonly severity: string;
  readonly message: string;
  readonly status: string;
  readonly createdAt: string;
}

describe("the operator's view", () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let tenants = 0;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 8,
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
        STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
        STRIPE_PLAN_PRICE_ID_PRO: PRICE,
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
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-RPT-05 answers an owner with the recorded runs', async () => {
    await recordRun('usage-rollup', 'succeeded', 1);
    await recordRun(
      'subscription-reconciliation',
      'failed',
      2,
      'job_failed',
      'the provider is down',
    );

    const response = await request(server)
      .get('/v1/jobs')
      .set('Authorization', `Bearer ${tokenFor('owner')}`);

    expect(response.status).toBe(200);
    const items = (response.body as { readonly items: readonly JobRunBody[] }).items;

    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items[0]?.jobName).toBe('subscription-reconciliation');
    expect(items[0]?.status).toBe('failed');
    expect(items[0]?.attempt).toBe(2);
    expect(items[0]?.errorCode).toBe('job_failed');
    expect(items[0]?.finishedAt).toBeDefined();
  });

  it('IT-RPT-05 returns the runs newest first', async () => {
    const before = await countRuns();

    await recordRun('usage-rollup', 'succeeded', 1);
    await recordRun('usage-rollup', 'succeeded', 1);

    const response = await request(server)
      .get('/v1/jobs')
      .set('Authorization', `Bearer ${tokenFor('owner')}`);

    const items = (response.body as { readonly items: readonly JobRunBody[] }).items;
    const instants = items.map((item) => new Date(item.startedAt).getTime());

    expect(instants).toEqual([...instants].sort((left, right) => right - left));
    expect(items.length).toBe(before + 2);
  });

  it('IT-RPT-05 answers an owner with the tenant own discrepancies', async () => {
    const tenantId = await createTenant('Drift Co');
    await recordIssue(tenantId, 'status_mismatch', 'open');

    const response = await request(server)
      .get('/v1/reconciliation')
      .set('Authorization', `Bearer ${tokenFor('owner', tenantId)}`);

    expect(response.status).toBe(200);
    const items = (response.body as { readonly items: readonly ReconciliationIssueBody[] }).items;

    expect(items).toHaveLength(1);
    expect(items[0]?.issueType).toBe('status_mismatch');
    expect(items[0]?.status).toBe('open');
    expect(items[0]?.tenantId).toBe(tenantId);
    expect(items[0]?.expectedState).toEqual({ status: 'active' });
    expect(items[0]?.actualState).toEqual({ status: 'past_due' });
  });

  it('IT-RPT-05 returns no other tenant discrepancy', async () => {
    const tenantId = await createTenant('Drift Co');
    const other = await createTenant('Other Drift Co');
    await recordIssue(other, 'plan_mismatch', 'open');

    const response = await request(server)
      .get('/v1/reconciliation')
      .set('Authorization', `Bearer ${tokenFor('owner', tenantId)}`);

    const items = (response.body as { readonly items: readonly ReconciliationIssueBody[] }).items;

    expect(items).toEqual([]);
  });

  it('IT-RPT-05 answers an owner with the tenant own alerts and the system ones', async () => {
    const tenantId = await createTenant('Alert Co');
    const other = await createTenant('Other Alert Co');
    await recordAlert(tenantId, 'reconciliation_mismatch', 'warning');
    await recordAlert(other, 'reconciliation_mismatch', 'warning');
    await recordAlert(null, 'job_failure', 'critical');

    const response = await request(server)
      .get('/v1/alerts')
      .set('Authorization', `Bearer ${tokenFor('owner', tenantId)}`);

    expect(response.status).toBe(200);
    const items = (response.body as { readonly items: readonly AlertBody[] }).items;

    expect(items).toHaveLength(2);
    expect(items.filter((item) => item.tenantId === tenantId)).toHaveLength(1);
    expect(items.filter((item) => item.tenantId === undefined)).toHaveLength(1);
    expect(items.every((item) => item.tenantId !== other)).toBe(true);
  });

  it('IT-RPT-05 carries the alert type, the severity, the message and the status', async () => {
    const tenantId = await createTenant('Alert Co');

    await recordAlert(tenantId, 'reconciliation_mismatch', 'warning', 'the plan drifted');

    const response = await request(server)
      .get('/v1/alerts')
      .set('Authorization', `Bearer ${tokenFor('owner', tenantId)}`);

    const items = (response.body as { readonly items: readonly AlertBody[] }).items;

    expect(items[0]?.type).toBe('reconciliation_mismatch');
    expect(items[0]?.severity).toBe('warning');
    expect(items[0]?.message).toBe('the plan drifted');
    expect(items[0]?.status).toBe('open');
    expect(items[0]?.createdAt).toBeDefined();
  });

  it('IT-RPT-05 starts a named job and answers with the run identifier', async () => {
    const response = await request(server)
      .post('/v1/jobs/usage-rollup/run')
      .set('Authorization', `Bearer ${tokenFor('owner')}`);

    expect(response.status).toBe(202);
    const body = response.body as { readonly runId: string; readonly jobName: string };

    expect(body.jobName).toBe('usage-rollup');
    expect(typeof body.runId).toBe('string');
    expect(body.runId).not.toBe('');
  });

  it('IT-RPT-05 writes the run record the answer names', async () => {
    const response = await request(server)
      .post('/v1/jobs/usage-rollup/run')
      .set('Authorization', `Bearer ${tokenFor('owner')}`);

    const body = response.body as { readonly runId: string };
    const answer = await application.query('SELECT job_name, status FROM job_runs WHERE id = $1', [
      body.runId,
    ]);

    expect(answer.rows).toHaveLength(1);
    expect(answer.rows[0]?.['job_name']).toBe('usage-rollup');
  });

  it('IT-RPT-05 refuses a job name the service does not know', async () => {
    const before = await countRuns();

    const response = await request(server)
      .post('/v1/jobs/no-such-job/run')
      .set('Authorization', `Bearer ${tokenFor('owner')}`);

    expect(response.status).toBe(400);
    const body = response.body as {
      readonly error: {
        readonly code: string;
        readonly details: { readonly fields: readonly { readonly field: string }[] };
      };
    };
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details.fields[0]?.field).toBe('name');
    expect(await countRuns()).toBe(before);
  });

  it('IT-RPT-05 refuses a member of the tenant that triggers a job', async () => {
    const response = await request(server)
      .post('/v1/jobs/usage-rollup/run')
      .set('Authorization', `Bearer ${tokenFor('member')}`);

    expect(response.status).toBe(403);
    expect((response.body as { readonly error: { readonly code: string } }).error.code).toBe(
      'FORBIDDEN',
    );
  });

  it('IT-RPT-05 refuses a member of the tenant', async () => {
    const response = await request(server)
      .get('/v1/jobs')
      .set('Authorization', `Bearer ${tokenFor('member')}`);

    expect(response.status).toBe(403);
    expect((response.body as { readonly error: { readonly code: string } }).error.code).toBe(
      'FORBIDDEN',
    );
  });

  it('IT-RPT-05 refuses a call that carries no credential', async () => {
    const response = await request(server).get('/v1/jobs');

    expect(response.status).toBe(401);
    expect((response.body as { readonly error: { readonly code: string } }).error.code).toBe(
      'UNAUTHORIZED',
    );
  });

  it('IT-RPT-05 refuses a limit it cannot use', async () => {
    const response = await request(server)
      .get('/v1/jobs?limit=0')
      .set('Authorization', `Bearer ${tokenFor('owner')}`);

    expect(response.status).toBe(400);
    expect((response.body as { readonly error: { readonly code: string } }).error.code).toBe(
      'VALIDATION_ERROR',
    );
  });

  async function recordRun(
    jobName: string,
    status: string,
    attempt: number,
    errorCode?: string,
    errorMessage?: string,
  ): Promise<void> {
    await application.query(
      `INSERT INTO job_runs (job_name, status, attempt, started_at, finished_at, error_code, error_message)
       VALUES ($1, $2, $3, now(), now(), $4, $5)`,
      [jobName, status, attempt, errorCode ?? null, errorMessage ?? null],
    );
  }

                                                                     
  async function createTenant(name: string): Promise<string> {
    tenants += 1;
    const created = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, `operator-${tenants}`],
    );
    return String(created.rows[0]?.['id']);
  }

  async function recordIssue(tenantId: string, issueType: string, status: string): Promise<void> {
    await application.query(
      `INSERT INTO reconciliation_issues (tenant_id, issue_type, expected_state, actual_state, status)
       VALUES ($1, $2, $3, $4, $5)`,
      [tenantId, issueType, { status: 'active' }, { status: 'past_due' }, status],
    );
  }

  async function countRuns(): Promise<number> {
    const answer = await application.query('SELECT count(*)::int AS count FROM job_runs');
    return Number(answer.rows[0]?.['count']);
  }

  async function recordAlert(
    tenantId: string | null,
    alertType: string,
    severity: string,
    message = 'the provider and the mirror disagree',
  ): Promise<void> {
    await application.query(
      `INSERT INTO alerts (tenant_id, alert_type, severity, message)
       VALUES ($1, $2, $3, $4)`,
      [tenantId, alertType, severity, message],
    );
  }
});

                                                                        
function tokenFor(
  role: 'owner' | 'member',
  tenantId = '22222222-2222-4222-8222-222222222222',
): string {
  const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, { now: () => new Date() }).issue(
    '11111111-1111-4111-8111-111111111111',
    tenantId,
    role,
  );
  return issued.token;
}
