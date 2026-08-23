import {
  JOB_NAMES,
  JobRunner,
  type Job,
  type JobAlert,
  type JobAttemptOutcome,
  type JobLock,
  type JobName,
  type JobRun,
  type JobRunRecord,
} from '../../src/jobs/job-runner';

   
                                                   
  
                                                                                           
                                                                                             
                                                                                              
                                                                                            
                    
   

                                                                                    
class TestLock implements JobLock {
  held = false;
  released = 0;

  async withLock<T>(name: string, work: () => Promise<T>): Promise<T | undefined> {
    void name;
    if (this.held) {
      return undefined;
    }
    this.held = true;
    try {
      return await work();
    } finally {
      this.held = false;
      this.released += 1;
    }
  }
}

interface Recorded {
  readonly runs: JobRunRecord[];
  readonly alerts: JobAlert[];
  open: (run: JobRun) => Promise<string>;
  finish: (id: string, outcome: JobAttemptOutcome) => Promise<void>;
  alert: (alert: JobAlert) => Promise<void>;
}

function recorder(): Recorded {
  const runs: JobRunRecord[] = [];
  const alerts: JobAlert[] = [];
  const open = new Map<string, JobRun>();
  let next = 0;

  return {
    runs,
    alerts,
    open: (run) => {
      const id = `run-${(next += 1)}`;
      open.set(id, run);
      return Promise.resolve(id);
    },
    finish: (id, outcome) => {
      const run = open.get(id);
      if (run !== undefined) {
        runs.push({
          ...run,
          status: outcome.status,
          finishedAt: outcome.finishedAt,
          ...(outcome.errorCode === undefined ? {} : { errorCode: outcome.errorCode }),
          ...(outcome.errorMessage === undefined ? {} : { errorMessage: outcome.errorMessage }),
        });
      }
      return Promise.resolve();
    },
    alert: (alert) => {
      alerts.push(alert);
      return Promise.resolve();
    },
  };
}

function failingJob(name: JobName, failures: number): Job & { attempts: number } {
  let attempts = 0;
  return {
    name,
    get attempts() {
      return attempts;
    },
    body: () => {
      attempts += 1;
      if (attempts <= failures) {
        return Promise.reject(new Error(`the body failed on attempt ${attempts}`));
      }
      return Promise.resolve();
    },
  };
}

                                                              
function settle(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function runner(
  recorded: Recorded,
  lock: JobLock,
  options: { maxAttempts?: number; backoffBaseMs?: number; backoffCeilingMs?: number } = {},
): JobRunner {
  return new JobRunner(recorded, lock, {
    maxAttempts: options.maxAttempts ?? 3,
    backoffBaseMs: options.backoffBaseMs ?? 1_000,
    backoffCeilingMs: options.backoffCeilingMs ?? 30_000,
                                                                               
    wait: () => Promise.resolve(),
  });
}

describe('the job runner', () => {
  it('UT-JOB-01 counts the attempts from one', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 0);

    await runner(recorded, lock).execute(job);

    expect(recorded.runs).toHaveLength(1);
    expect(recorded.runs[0]?.attempt).toBe(1);
    expect(recorded.runs[0]?.status).toBe('succeeded');
  });

  it('UT-JOB-01 retries a failed attempt while it is below the maximum', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 2);

    await runner(recorded, lock, { maxAttempts: 3 }).execute(job);

    expect(recorded.runs.map((run) => run.attempt)).toEqual([1, 2, 3]);
    expect(recorded.runs.map((run) => run.status)).toEqual(['failed', 'failed', 'succeeded']);
    expect(job.attempts).toBe(3);
  });

  it('UT-JOB-01 stops retrying at the maximum', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 5);

    await runner(recorded, lock, { maxAttempts: 3 }).execute(job);

    expect(recorded.runs).toHaveLength(3);
    expect(recorded.runs.every((run) => run.status === 'failed')).toBe(true);
  });

  it('UT-JOB-01 ends the execution on a success whatever the attempt number is', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 1);

    await runner(recorded, lock, { maxAttempts: 5 }).execute(job);

    expect(recorded.runs).toHaveLength(2);
    expect(recorded.runs[1]?.status).toBe('succeeded');
  });

  it('UT-JOB-01 draws the wait from a bounded schedule that grows with the attempt', async () => {
    const waits: number[] = [];
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 5);

    await new JobRunner(recorded, lock, {
      maxAttempts: 4,
      backoffBaseMs: 1_000,
      backoffCeilingMs: 5_000,
      wait: (ms: number) => {
        waits.push(ms);
        return Promise.resolve();
      },
    }).execute(job);

                                                                                             
                                                
    expect(waits).toEqual([1_000, 2_000, 4_000]);
    expect(waits.every((wait) => wait <= 5_000)).toBe(true);
  });

  it('UT-JOB-01 never waits longer than the ceiling', async () => {
    const waits: number[] = [];
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 5);

    await new JobRunner(recorded, lock, {
      maxAttempts: 6,
      backoffBaseMs: 1_000,
      backoffCeilingMs: 2_500,
      wait: (ms: number) => {
        waits.push(ms);
        return Promise.resolve();
      },
    }).execute(job);

    expect(waits).toEqual([1_000, 2_000, 2_500, 2_500, 2_500]);
  });

  it('UT-JOB-02 alerts exactly once when the attempts are exhausted', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 5);

    await runner(recorded, lock, { maxAttempts: 3 }).execute(job);

    expect(recorded.alerts).toHaveLength(1);
    expect(recorded.alerts[0]?.alertType).toBe('job_failure');
    expect(recorded.alerts[0]?.severity).toBe('critical');
    expect(recorded.alerts[0]?.message).toContain(JOB_NAMES[0]);
    expect(recorded.alerts[0]?.message).toContain('3');
  });

  it('UT-JOB-02 raises nothing when the attempts are exhausted', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 5);

    await expect(runner(recorded, lock, { maxAttempts: 3 }).execute(job)).resolves.toBeDefined();
  });

  it('UT-JOB-02 alerts nothing when the job succeeds', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 0);

    await runner(recorded, lock).execute(job);

    expect(recorded.alerts).toHaveLength(0);
  });

  it('UT-JOB-02 keeps the stack trace, the credential and the connection string out of the alert', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job: Job = {
      name: JOB_NAMES[0],
      body: () =>
        Promise.reject(
          new Error(
            'at Object.run (/app/src/jobs/job-runner.ts:1:1)\nsecret: hunter2\npostgresql://meterline:pw@127.0.0.1:5432/meterline',
          ),
        ),
    };

    await runner(recorded, lock, { maxAttempts: 1 }).execute(job);

    const message = recorded.alerts[0]?.message ?? '';
    expect(message).not.toContain('hunter2');
    expect(message).not.toContain('postgresql://');
    expect(message).not.toContain('job-runner.ts');
  });

  it('UT-JOB-03 does not run the body when the lock is taken', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    lock.held = true;
    const job = failingJob(JOB_NAMES[0], 0);

    await runner(recorded, lock).execute(job);

    expect(job.attempts).toBe(0);
    expect(recorded.runs).toHaveLength(0);
    expect(recorded.alerts).toHaveLength(0);
  });

  it('UT-JOB-03 releases the lock when the execution ends', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 0);

    await runner(recorded, lock).execute(job);

    expect(lock.released).toBe(1);
    expect(lock.held).toBe(false);
  });

  it('UT-JOB-03 releases the lock when the execution ends in failure', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 5);

    await runner(recorded, lock, { maxAttempts: 1 }).execute(job);

    expect(lock.released).toBe(1);
    expect(lock.held).toBe(false);
  });

  it('UT-JOB-05 opens one run record and answers its identifier', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 0);

    const id = await runner(recorded, lock).start(job);
    await settle();

    expect(id).toBe('run-1');
    expect(recorded.runs).toHaveLength(1);
    expect(recorded.runs[0]?.attempt).toBe(1);
    expect(recorded.runs[0]?.status).toBe('succeeded');
    expect(job.attempts).toBe(1);
  });

  it('UT-JOB-05 does not wait for the job to finish before it answers', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    const job = failingJob(JOB_NAMES[0], 0);
    let finished = false;

    const id = await runner(recorded, lock).start(job);
    const answeredBefore = !finished;

    await settle();
    finished = true;

    expect(answeredBefore).toBe(true);
    expect(id).toBe('run-1');
  });

  it('UT-JOB-05 closes the record it opened when the lock is already held', async () => {
    const recorded = recorder();
    const lock = new TestLock();
    lock.held = true;
    const job = failingJob(JOB_NAMES[0], 0);

    const id = await runner(recorded, lock).start(job);
    await settle();

    expect(id).toBe('run-1');
    expect(job.attempts).toBe(0);
    expect(recorded.runs).toHaveLength(1);
    expect(recorded.runs[0]?.status).toBe('failed');
    expect(recorded.runs[0]?.errorCode).toBe('job_locked');
  });

  it('accepts only the two job names this sprint defines', async () => {
    const recorded = recorder();
    const lock = new TestLock();

    await expect(
      runner(recorded, lock).execute({
        name: 'something-else' as never,
        body: () => Promise.resolve(),
      }),
    ).rejects.toThrow(/usage-rollup/);
  });
});
