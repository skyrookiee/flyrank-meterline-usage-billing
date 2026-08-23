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
  readonly finishedAt?: string;
  readonly errorCode?: string;
  readonly errorMessage?: string;
}

describe("the operator's view", () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;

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
    expect(items[0]?.errorMessage).toBe('the provider is down');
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

  async function countRuns(): Promise<number> {
    const answer = await application.query('SELECT count(*)::int AS count FROM job_runs');
    return Number(answer.rows[0]?.['count']);
  }
});

                                                                        
function tokenFor(role: 'owner' | 'member'): string {
  const issued = new AccessTokenService(SIGNING_SECRET, LIFETIME, { now: () => new Date() }).issue(
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    role,
  );
  return issued.token;
}
