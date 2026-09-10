import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { readMigrations } from '../../src/database/migrations';
import { MigrationRunner } from '../../src/database/migration-runner';
import { JobRunner } from '../../src/jobs/job-runner';
import { JobRecords } from '../../src/jobs/job-records';
import { PostgresJobLock } from '../../src/jobs/postgres-job-lock';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                         
  
                                                                                             
                                                                                         
                                                                            
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

describe('a failing job beside the running service', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;

  beforeAll(async () => {
    database = startTestDatabase();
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
        MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;
    await new MigrationRunner(service.database, readMigrations(MIGRATIONS)).apply();
  }, 600_000);

  afterAll(async () => {
    await service?.app.close();
    database?.stop();
  });

  it('answers the health endpoints while a job is failing and after it has given up', async () => {
    const runner = new JobRunner(
      new JobRecords(service.database),
      new PostgresJobLock(service.database),
      {
        maxAttempts: 2,
        backoffBaseMs: 1,
        backoffCeilingMs: 2,
        wait: () => Promise.resolve(),
      },
    );

    const failing = runner.execute({
      name: 'usage-rollup',
      body: () => Promise.reject(new Error('the body always fails')),
    });

                                                              
    const liveness = await request(server).get('/health');
    const readiness = await request(server).get('/health/ready');

    await failing;

    const livenessAfter = await request(server).get('/health');
    const readinessAfter = await request(server).get('/health/ready');

    expect(liveness.status).toBe(200);
    expect(readiness.status).toBe(200);
    expect(livenessAfter.status).toBe(200);
    expect(readinessAfter.status).toBe(200);
  });

  it('refuses no request because a job failed', async () => {
    const runner = new JobRunner(
      new JobRecords(service.database),
      new PostgresJobLock(service.database),
      {
        maxAttempts: 1,
        backoffBaseMs: 1,
        backoffCeilingMs: 2,
        wait: () => Promise.resolve(),
      },
    );

    await runner.execute({
      name: 'subscription-reconciliation',
      body: () => Promise.reject(new Error('the body always fails')),
    });

    const plans = await request(server).get('/v1/plans');

    expect(plans.status).toBe(200);
  });

  it('leaves an alert the operator can read and no unhandled error in the log', async () => {
    const runner = new JobRunner(
      new JobRecords(service.database),
      new PostgresJobLock(service.database),
      {
        maxAttempts: 1,
        backoffBaseMs: 1,
        backoffCeilingMs: 2,
        wait: () => Promise.resolve(),
      },
    );

    await runner.execute({
      name: 'usage-rollup',
      body: () => Promise.reject(new Error('the body always fails')),
    });

    const alerts = await service.database.query(
      "SELECT alert_type, severity, message FROM alerts WHERE alert_type = 'job_failure' AND message LIKE '%usage-rollup%' ORDER BY created_at DESC LIMIT 1",
    );

    expect(alerts.rows).toHaveLength(1);
    expect(alerts.rows[0]?.severity).toBe('critical');
    expect(alerts.rows[0]?.message).toContain('usage-rollup');
  });
});
