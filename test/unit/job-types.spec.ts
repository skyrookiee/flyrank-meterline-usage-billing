import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { JOB_FAILURE_ALERT_TYPE, JOB_NAMES, JobRunner } from '../../src/jobs/job-runner';

   
                           
  
                                                                                     
                                                                                           
                                                                                           
              
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe("the job runner's shapes", () => {
  it('UT-OPS-19 offers the shapes through the runner it always did', () => {
    console.log('the job names', JOB_NAMES);

    expect(JOB_NAMES).toEqual([
      'usage-rollup',
      'subscription-reconciliation',
      'invoice-finalize',
      'retention-sweep',
      'outbox-dispatch',
      'usage-reservation-sweep',
    ]);
    expect(JOB_FAILURE_ALERT_TYPE).toBe('job_failure');
    expect(typeof JobRunner).toBe('function');
  });

  it('UT-OPS-19 keeps the shapes in a module of their own', () => {
    const runner = readFileSync(join(applicationDirectory, 'src', 'jobs', 'job-runner.ts'), 'utf8');
    const shapes = readFileSync(join(applicationDirectory, 'src', 'jobs', 'job-types.ts'), 'utf8');

    console.log('the shapes module', shapes.slice(0, 300));

    expect(shapes).toContain('export const JOB_NAMES');
    expect(shapes).toContain('export interface JobAlert');
    expect(runner).toContain("export * from './job-types';");
  });

  it("UT-OPS-19 keeps the runner under the project's own line limit", () => {
    const runner = readFileSync(join(applicationDirectory, 'src', 'jobs', 'job-runner.ts'), 'utf8');
    const lines = runner.split('\n').length;

    console.log('the runner', lines, 'lines');

    expect(lines).toBeLessThan(300);
  });
});
