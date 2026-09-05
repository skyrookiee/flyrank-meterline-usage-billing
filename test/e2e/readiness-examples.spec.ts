import { readinessExamples } from '../../src/release/release-gate';

   
                                             
  
                                                                                            
                                                                                
   

const RUNBOOK = [
  'The readiness answer is `{"status":"ok","checks":{"database":{"status":"ok","latencyMs":0}}}`.',
  '',
  'A degraded answer carries `{"status":"degraded","checks":{"database":{"status":"unavailable"}}}`.',
].join('\n');

const CHECKS = ['database'];

describe('the readiness examples the runbook states', () => {
  it('E2E-REL-52 passes when every example names the check the service runs', () => {
    const examples = readinessExamples({ runbook: RUNBOOK, checks: CHECKS });

    console.log('the mismatches', examples.mismatches);

    expect(examples.mismatches).toEqual([]);
  });

  it('E2E-REL-52 names an example that names no check', () => {
    const examples = readinessExamples({
      runbook: 'The readiness answer is `{"status":"ok","checks":{}}`.',
      checks: CHECKS,
    });

    console.log('the mismatches', examples.mismatches);

    expect(examples.mismatches.join(' ')).toContain('database');
  });

  it('E2E-REL-52 names an example that names another check', () => {
    const examples = readinessExamples({
      runbook: 'The readiness answer is `{"status":"ok","checks":{"cache":{"status":"ok"}}}`.',
      checks: CHECKS,
    });

    console.log('the mismatches', examples.mismatches);

    expect(examples.mismatches.join(' ')).toContain('cache');
  });

  it('E2E-REL-52 names a check the service runs and no example names', () => {
    const examples = readinessExamples({
      runbook: 'The readiness answer is `{"status":"ok","checks":{"database":{"status":"ok"}}}`.',
      checks: ['database', 'cache'],
    });

    console.log('the mismatches', examples.mismatches);

    expect(examples.mismatches.join(' ')).toContain('cache');
  });
});
