import type { Response } from 'express';
import { HealthService } from '../../src/health/health.service';
import { ServiceState } from '../../src/health/service-state';
import { RequestIdMiddleware } from '../../src/http/request-id.middleware';
import { Metrics } from '../../src/observability/metrics';
import { FakeResponse, fakeRequest } from '../helpers/fake-http';

describe('the draining state', () => {
  it('keeps the process alive and reports the readiness as degraded', async () => {
    const state = new ServiceState();
    const health = new HealthService(state);

    state.beginDraining();

    expect(health.liveness().status).toBe('ok');
    expect((await health.readiness()).status).toBe('degraded');
  });

  it('refuses work that arrives after the drain began', () => {
    const state = new ServiceState();
    const response = new FakeResponse();
    const next = jest.fn();

    state.beginDraining();
    new RequestIdMiddleware(state, new Metrics()).use(
      fakeRequest(),
      response as unknown as Response,
      next,
    );

    expect(next).not.toHaveBeenCalled();
    expect(response.statusCode).toBe(503);
    expect(response.body).toEqual({ status: 'degraded', checks: {} });
  });

  it('keeps answering the probes while it drains', () => {
    const state = new ServiceState();
    const next = jest.fn();

    state.beginDraining();
    new RequestIdMiddleware(state, new Metrics()).use(
      fakeRequest({ path: '/health/ready' }),
      new FakeResponse() as unknown as Response,
      next,
    );

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('counts the requests that are in flight', () => {
    const state = new ServiceState();
    const response = new FakeResponse();

    new RequestIdMiddleware(state, new Metrics()).use(
      fakeRequest(),
      response as unknown as Response,
      () => {},
    );

    expect(state.requestsInFlight()).toBe(1);

    response.finish();

    expect(state.requestsInFlight()).toBe(0);
  });

  it('does not count a refused request as work in flight', () => {
    const state = new ServiceState();

    state.beginDraining();
    new RequestIdMiddleware(state, new Metrics()).use(
      fakeRequest(),
      new FakeResponse() as unknown as Response,
      () => {},
    );

    expect(state.requestsInFlight()).toBe(0);
  });

  it('waits until the work in flight is finished', async () => {
    const state = new ServiceState();
    state.requestStarted();

    const idle = state.waitForIdle();
    state.requestFinished();
    await idle;

    expect(state.requestsInFlight()).toBe(0);
  });
});
