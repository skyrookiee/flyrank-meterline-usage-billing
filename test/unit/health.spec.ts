import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HealthService } from '../../src/health/health.service';
import { ServiceState } from '../../src/health/service-state';
import { SERVICE_ID, SERVICE_VERSION } from '../../src/service-identity';

const manifest = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')) as {
  version: string;
};

function healthService(): HealthService {
  return new HealthService(new ServiceState());
}

describe('the health of the service', () => {
  it('UT-OPS-09 reports the liveness of the process and touches nothing', () => {
    const health = healthService();
    const run = jest.fn();
    health.register({ name: 'database', run });

    const answer = health.liveness();

    expect(answer.status).toBe('ok');
    expect(answer.service).toBe(SERVICE_ID);
    expect(answer.version).toBe(SERVICE_VERSION);
    expect(answer.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(run).not.toHaveBeenCalled();
  });

  it('reports the version of the package that was started', () => {
    const health = healthService();

    expect(health.liveness().version).toBe(manifest.version);
  });

  it('never lets the uptime decrease', async () => {
    const health = healthService();

    const first = health.liveness().uptimeSeconds;
    await new Promise((resolve) => setTimeout(resolve, 50));
    const second = health.liveness().uptimeSeconds;

    expect(second).toBeGreaterThanOrEqual(first);
  });

  it('is ready when there is nothing to check', async () => {
    const health = healthService();

    const answer = await health.readiness();

    expect(answer.status).toBe('ok');
    expect(answer.checks).toEqual({});
  });

  it('runs every registered check once per readiness call', async () => {
    const health = healthService();
    const run = jest.fn(() => Promise.resolve({ status: 'ok' as const }));
    health.register({ name: 'database', run });

    await health.readiness();

    expect(run).toHaveBeenCalledTimes(1);
  });

  it('UT-OPS-09 reports a failing check as degraded and discloses nothing', async () => {
    const health = healthService();
    health.register({
      name: 'database',
      run: () => Promise.reject(new Error('connect ECONNREFUSED 10.0.0.5:5432 password=hunter2')),
    });

    const answer = await health.readiness();

    expect(answer.status).toBe('degraded');
    expect(answer.checks['database']).toEqual({ status: 'unavailable' });
    expect(JSON.stringify(answer)).not.toContain('hunter2');
    expect(JSON.stringify(answer)).not.toContain('10.0.0.5');
    expect(JSON.stringify(answer)).not.toContain('5432');
  });

  it('reports a check that answers that it is unavailable', async () => {
    const health = healthService();
    health.register({ name: 'database', run: () => Promise.resolve({ status: 'unavailable' }) });

    const answer = await health.readiness();

    expect(answer.status).toBe('degraded');
    expect(answer.checks['database']).toEqual({ status: 'unavailable' });
  });
});
