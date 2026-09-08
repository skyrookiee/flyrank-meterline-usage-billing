   
                                              
  
                                                                                      
                                                                                
   

import {
  startSchemaFixture,
  stopSchemaFixture,
  migratedDatabase,
  refuses,
  insertJobRun,
} from './operational-schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
});

describe('the job run', () => {
  it('refuses a run that claims to be below the first attempt', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_m');

    const zero = await refuses(
      client,
      'INSERT INTO job_runs (job_name, status, attempt) VALUES ($1, $2, $3)',
      ['rollup', 'running', 0],
    );
    expect(zero.code).toBe('23514');
    expect(zero.constraint).toBe('job_runs_attempt_positive');

    const negative = await refuses(
      client,
      'INSERT INTO job_runs (job_name, status, attempt) VALUES ($1, $2, $3)',
      ['rollup', 'running', -1],
    );
    expect(negative.constraint).toBe('job_runs_attempt_positive');

    const remaining = await client.query('SELECT count(*) AS total FROM job_runs');
    expect(Number(remaining.rows[0]?.['total'])).toBe(0);
  });

  it('accepts a run whose first attempt is running', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_n');

    const run = await insertJobRun(client, { attempt: 1, status: 'running' });

    expect(run['attempt']).toBe(1);
    expect(run['status']).toBe('running');
    expect(run['finished_at']).toBeNull();
  });

  it('records a job that failed twice and succeeded on the third attempt', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_o');

    await insertJobRun(client, { attempt: 1, status: 'failed', error_code: 'timeout' });
    await insertJobRun(client, { attempt: 2, status: 'failed', error_code: 'timeout' });
    await insertJobRun(client, { attempt: 3, status: 'succeeded' });

    const runs = await client.query('SELECT attempt, status FROM job_runs ORDER BY attempt');
    expect(runs.rows.map((row) => [row['attempt'], row['status']])).toEqual([
      [1, 'failed'],
      [2, 'failed'],
      [3, 'succeeded'],
    ]);
  });

  it('refuses a status outside the closed set', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_p');

    const refusal = await refuses(
      client,
      'INSERT INTO job_runs (job_name, status, attempt) VALUES ($1, $2, $3)',
      ['rollup', 'cancelled', 1],
    );
    expect(refusal.code).toBe('22P02');
    expect(refusal.message).toContain('job_status');
  });
});
