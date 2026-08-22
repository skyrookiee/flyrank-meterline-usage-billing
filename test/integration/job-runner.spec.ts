import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { readMigrations } from '../../src/database/migrations';
import { MigrationRunner } from '../../src/database/migration-runner';
import { JobRunner, type Job } from '../../src/jobs/job-runner';
import { JobRecords } from '../../src/jobs/job-records';
import { PostgresJobLock } from '../../src/jobs/postgres-job-lock';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                     
  
                                                                                         
                                                                                              
                                                                                          
   

const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');

                                                                                               
function runnerFor(database: DatabaseClient, maxAttempts = 3): JobRunner {
  return new JobRunner(new JobRecords(database), new PostgresJobLock(database), {
    maxAttempts,
    backoffBaseMs: 1,
    backoffCeilingMs: 5,
    wait: () => Promise.resolve(),
  });
}

async function runsOf(
  database: DatabaseClient,
  jobName: string,
): Promise<
  {
    attempt: number;
    status: string;
    started_at: Date;
    finished_at: Date | null;
    error_code: string | null;
    error_message: string | null;
  }[]
> {
  const answer = await database.query(
    'SELECT attempt, status, started_at, finished_at, error_code, error_message FROM job_runs WHERE job_name = $1 ORDER BY started_at, attempt',
    [jobName],
  );
  return answer.rows as never;
}

async function alertsOf(
  database: DatabaseClient,
): Promise<{ alert_type: string; severity: string; message: string; tenant_id: string | null }[]> {
  const answer = await database.query(
    'SELECT alert_type, severity, message, tenant_id FROM alerts ORDER BY created_at',
  );
  return answer.rows as never;
}

describe('the job runner against a real database', () => {
  let database: TestDatabase;
  let client: DatabaseClient;

  beforeAll(async () => {
    database = startTestDatabase();
    client = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 10_000,
    });
    await new MigrationRunner(client, readMigrations(MIGRATIONS)).apply();
  }, 600_000);

  afterAll(async () => {
    await client.close();
    database.stop();
  });

  beforeEach(async () => {
    await client.query('DELETE FROM alerts');
    await client.query('DELETE FROM job_runs');
  });

  it('IT-JOB-01 records one complete run for a job that succeeds', async () => {
    const job: Job = { name: 'usage-rollup', body: () => Promise.resolve() };

    await runnerFor(client).execute(job);

    const runs = await runsOf(client, 'usage-rollup');
    expect(runs).toHaveLength(1);
    expect(runs[0]?.attempt).toBe(1);
    expect(runs[0]?.status).toBe('succeeded');
    expect(runs[0]?.started_at).toBeInstanceOf(Date);
    expect(runs[0]?.finished_at).toBeInstanceOf(Date);
    expect(runs[0]?.error_code).toBeNull();
    expect(await alertsOf(client)).toHaveLength(0);
  });

  it('IT-JOB-01 records one row per attempt when a job fails and then succeeds', async () => {
    let attempts = 0;
    const job: Job = {
      name: 'usage-rollup',
      body: () => {
        attempts += 1;
        if (attempts < 3) {
          return Promise.reject(new Error(`the body failed on attempt ${attempts}`));
        }
        return Promise.resolve();
      },
    };

    await runnerFor(client).execute(job);

    const runs = await runsOf(client, 'usage-rollup');
    expect(runs.map((run) => run.attempt)).toEqual([1, 2, 3]);
    expect(runs.map((run) => run.status)).toEqual(['failed', 'failed', 'succeeded']);
    expect(runs[0]?.error_code).not.toBeNull();
    expect(runs[0]?.error_message).not.toBeNull();
    expect(runs[0]?.finished_at).toBeInstanceOf(Date);
    expect(await alertsOf(client)).toHaveLength(0);
  });

  it('IT-JOB-02 records one row per attempt and one alert when a job always fails', async () => {
    const job: Job = {
      name: 'subscription-reconciliation',
      body: () => Promise.reject(new Error('the body always fails')),
    };

    await runnerFor(client, 3).execute(job);

    const runs = await runsOf(client, 'subscription-reconciliation');
    expect(runs).toHaveLength(3);
    expect(runs.every((run) => run.status === 'failed')).toBe(true);
    expect(runs.every((run) => run.started_at instanceof Date)).toBe(true);
    expect(runs.every((run) => run.finished_at instanceof Date)).toBe(true);
    expect(runs.some((run) => run.status === 'running')).toBe(false);

    const alerts = await alertsOf(client);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.alert_type).toBe('job_failure');
    expect(alerts[0]?.severity).toBe('critical');
    expect(alerts[0]?.message).toContain('subscription-reconciliation');
    expect(alerts[0]?.tenant_id).toBeNull();
  });

  it('IT-JOB-02 leaves the process alive and the database reachable after the exhaustion', async () => {
    const job: Job = {
      name: 'usage-rollup',
      body: () => Promise.reject(new Error('the body always fails')),
    };

    await runnerFor(client, 2).execute(job);

                                                                                         
    const answer = await client.query('SELECT 1 AS ok');
    expect(answer.rows[0]?.ok).toBe(1);
  });

  it('does not run one job twice at the same time', async () => {
    let running = 0;
    let overlapped = false;
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });

    const job: Job = {
      name: 'usage-rollup',
      body: () => {
        running += 1;
        if (running > 1) {
          overlapped = true;
        }
        return held.then(() => {
          running -= 1;
        });
      },
    };

    const runner = runnerFor(client);
    const first = runner.execute(job);
                                                                               
    await new Promise((resolve) => setTimeout(resolve, 50));
    const second = await runner.execute(job);

    release();
    await first;

    expect(overlapped).toBe(false);
    expect(second).toBe('skipped');
                                                                            
    expect(await runsOf(client, 'usage-rollup')).toHaveLength(1);
  });
});
