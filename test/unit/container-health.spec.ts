import {
  classifyHealth,
  HEALTH_FAILURE_BUDGET,
  HEALTH_INTERVAL_MS,
  HEALTH_SOURCE_PATH,
  HEALTH_START_PERIOD_MS,
  HEALTH_TIMEOUT_MS,
  LIVENESS_PATH,
} from '../../src/deployment/container-health';

describe('the container health', () => {
  it('UT-CNT-04 calls a 200 readiness healthy', () => {
    expect(classifyHealth(200)).toBe('healthy');
  });

  it('UT-CNT-04 calls a failing readiness unhealthy', () => {
    expect(classifyHealth(503)).toBe('unhealthy');
    expect(classifyHealth(500)).toBe('unhealthy');
    expect(classifyHealth(404)).toBe('unhealthy');
  });

  it('asks the readiness endpoint and never the liveness endpoint', () => {
    expect(HEALTH_SOURCE_PATH).toBe('/health/ready');
    expect(HEALTH_SOURCE_PATH).not.toBe(LIVENESS_PATH);
  });

  it('UT-CNT-04 takes no liveness answer at all, so one can never make a container healthy', () => {
    expect(classifyHealth).toHaveLength(1);
    expect(classifyHealth(503)).toBe('unhealthy');
  });

  it('declares parameters that cannot restart a healthy service', () => {
    expect(HEALTH_TIMEOUT_MS).toBeLessThan(HEALTH_INTERVAL_MS);
    expect(HEALTH_FAILURE_BUDGET).toBeGreaterThan(1);
    expect(HEALTH_START_PERIOD_MS).toBeGreaterThan(HEALTH_INTERVAL_MS);
  });
});
