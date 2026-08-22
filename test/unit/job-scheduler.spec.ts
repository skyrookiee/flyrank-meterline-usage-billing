import { JobScheduler } from '../../src/jobs/job-scheduler';
import type { Job } from '../../src/jobs/job-runner';

   
                                      
  
                                                                                           
                                                                                             
                                            
   

                                                      
function executor(outcomes: ('succeeded' | 'failed' | 'skipped')[] = []) {
  const ran: string[] = [];
  return {
    ran,
    execute: (job: Job) => {
      ran.push(job.name);
      return Promise.resolve(outcomes.shift() ?? 'succeeded');
    },
  };
}

                                                    
function schedulerFor(runner: ReturnType<typeof executor>, reported: string[] = []) {
  return new JobScheduler(runner, {
    tickMs: 1_000,
    wait: () => Promise.resolve(),
    report: (event) => {
      reported.push(event);
    },
  });
}

describe('the job scheduler', () => {
  it('finds a registered job by its name, and nothing for a name it does not know', () => {
    const scheduler = schedulerFor(executor());
    scheduler.register({
      job: { name: 'usage-rollup', body: () => Promise.resolve() },
      everyMs: 60_000,
    });

    expect(scheduler.find('usage-rollup')?.name).toBe('usage-rollup');
    expect(scheduler.find('subscription-reconciliation')).toBeUndefined();
  });

  it('runs a job that is due', async () => {
    const runner = executor();
    const scheduler = schedulerFor(runner);
    scheduler.register({
      job: { name: 'usage-rollup', body: () => Promise.resolve() },
      everyMs: 60_000,
    });

    await scheduler.tick(1_000);

    expect(runner.ran).toEqual(['usage-rollup']);
  });

  it('does not run a job again before its period has passed', async () => {
    const runner = executor();
    const scheduler = schedulerFor(runner);
    scheduler.register({
      job: { name: 'usage-rollup', body: () => Promise.resolve() },
      everyMs: 60_000,
    });

    await scheduler.tick(1_000);
    await scheduler.tick(2_000);

    expect(runner.ran).toEqual(['usage-rollup']);
  });

  it('runs a job again once its period has passed', async () => {
    const runner = executor();
    const scheduler = schedulerFor(runner);
    scheduler.register({
      job: { name: 'usage-rollup', body: () => Promise.resolve() },
      everyMs: 60_000,
    });

    await scheduler.tick(1_000);
    await scheduler.tick(61_000);

    expect(runner.ran).toEqual(['usage-rollup', 'usage-rollup']);
  });

  it('keeps going when one job fails', async () => {
    const runner = executor(['failed', 'succeeded']);
    const scheduler = schedulerFor(runner);
    scheduler.register({
      job: { name: 'usage-rollup', body: () => Promise.resolve() },
      everyMs: 60_000,
    });
    scheduler.register({
      job: { name: 'subscription-reconciliation', body: () => Promise.resolve() },
      everyMs: 60_000,
    });

    await scheduler.tick(1_000);

    expect(runner.ran).toEqual(['usage-rollup', 'subscription-reconciliation']);
  });

  it('raises nothing into the loop when a job fails in a way the runner did not anticipate', async () => {
    const reported: string[] = [];
    const scheduler = new JobScheduler(
      {
        execute: () => Promise.reject(new Error('the body exploded')),
      },
      {
        tickMs: 1_000,
        wait: () => Promise.resolve(),
        report: (event) => {
          reported.push(event);
        },
      },
    );
    scheduler.register({
      job: { name: 'usage-rollup', body: () => Promise.resolve() },
      everyMs: 60_000,
    });

    await expect(scheduler.tick(1_000)).rejects.toThrow('the body exploded');
    expect(reported).toEqual([]);
  });

  it('reports what each job ended with', async () => {
    const reported: string[] = [];
    const runner = executor(['failed']);
    const scheduler = schedulerFor(runner, reported);
    scheduler.register({
      job: { name: 'usage-rollup', body: () => Promise.resolve() },
      everyMs: 60_000,
    });

    await scheduler.tick(1_000);

    expect(reported).toEqual(['job.finished']);
  });

  it('stops when it is asked to stop', async () => {
    const runner = executor();
    const scheduler = schedulerFor(runner);
    scheduler.register({
      job: { name: 'usage-rollup', body: () => Promise.resolve() },
      everyMs: 60_000,
    });

    scheduler.start();
    await scheduler.stop();

    expect(scheduler.isRunning).toBe(false);
  });

  it('stops without waiting for the tick to finish', async () => {
    const runner = executor();
                                                         
    const scheduler = new JobScheduler(runner, {
      tickMs: 3_600_000,
      wait: () => Promise.resolve(),
      report: () => undefined,
    });

    scheduler.start();
    await scheduler.stop();

    expect(scheduler.isRunning).toBe(false);
  });
});
