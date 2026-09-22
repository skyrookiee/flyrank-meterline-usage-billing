import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { BindRefused, startService, StartupRefused } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { ErrorContractFilter } from '../../src/errors/error-contract.filter';
import { HealthService } from '../../src/health/health.service';
import { ServiceState } from '../../src/health/service-state';
import { RequestIdMiddleware } from '../../src/http/request-id.middleware';
import { JobScheduler } from '../../src/jobs/job-scheduler';
import { currentLogLevel } from '../../src/logging/logger';
import { SERVICE_ID, SERVICE_VERSION } from '../../src/service-identity';
import { reserveFreePort, waitFor } from '../helpers/app-process';
import { captureLogLines, parseLogLines } from '../helpers/log-capture';

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const DATABASE_URL =
  'postgresql://meterline:meterline-test-database-password@127.0.0.1:5432/meterline';
const MIGRATIONS_DIR = join(__dirname, '..', '..', 'db', 'migrations');

const started: RunningService[] = [];

afterEach(async () => {
  for (const service of started.splice(0)) {
    await service.app.close().catch(() => undefined);
  }
});

function completeEnvironment(port: number): NodeJS.ProcessEnv {
  return {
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
    LOG_LEVEL: 'info',
    DATABASE_URL,
    DATABASE_STATEMENT_TIMEOUT_MS: '15000',
    MIGRATIONS_DIR,
  };
}

describe('the wired application', () => {
  it('refuses an incomplete environment and names what is missing', async () => {
    const exit = jest.fn();

    const failure = await startService({ env: {}, exit }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(StartupRefused);
    expect((failure as StartupRefused).problems.map((problem) => problem.variable)).toEqual([
      'JWT_SECRET',
      'DATABASE_URL',
      'MIGRATIONS_DIR',
      'DATABASE_STATEMENT_TIMEOUT_MS',
      'STRIPE_WEBHOOK_SECRET',
      'PUBLIC_BASE_URL',
      'STRIPE_SECRET_KEY',
      'STRIPE_PLAN_PRICE_ID_PRO',
    ]);
    expect(exit).not.toHaveBeenCalled();
  });

  it('refuses a live provider with no credential and a stand-in in production', async () => {
    const port = await reserveFreePort();

    const live = await startService({
      env: { ...completeEnvironment(port), AI_MODE: 'live', OPENAI_API_KEY: '' },
      exit: jest.fn(),
    }).catch((error: unknown) => error);

    expect(live).toBeInstanceOf(StartupRefused);
    expect((live as StartupRefused).problems.map((problem) => problem.variable)).toContain(
      'OPENAI_API_KEY',
    );

    const stand = await startService({
      env: { ...completeEnvironment(port), PAYMENT_PROVIDER: 'mock', NODE_ENV: 'production' },
      exit: jest.fn(),
    }).catch((error: unknown) => error);

    expect(stand).toBeInstanceOf(StartupRefused);
    expect((stand as StartupRefused).problems.map((problem) => problem.variable)).toContain(
      'PAYMENT_PROVIDER',
    );
  });

  it('UT-OPS-12 starts with a complete environment and contains every component', async () => {
    const port = await reserveFreePort();

    const service = await startService({
      env: completeEnvironment(port),
      exit: jest.fn(),
    });
    started.push(service);

    expect(service.config.port).toBe(port);
    expect(service.health).toBeInstanceOf(HealthService);
    expect(service.state).toBeInstanceOf(ServiceState);
    expect(service.requestIdentity).toBeInstanceOf(RequestIdMiddleware);
    expect(service.errorContract).toBeInstanceOf(ErrorContractFilter);
    expect(currentLogLevel()).toBe('info');
  });

  it('announces the service with four fields and discloses nothing', async () => {
    const port = await reserveFreePort();
    const capture = captureLogLines();
    let service: RunningService;

    try {
      service = await startService({ env: completeEnvironment(port), exit: jest.fn() });
    } finally {
      capture.restore();
    }
    started.push(service);

    const lines = parseLogLines(capture.lines);
    const announcement = lines.find((line) => line['event'] === 'service.listening');

    expect(announcement).toBeDefined();
    expect(Object.keys(announcement ?? {}).sort()).toEqual([
      'environment',
      'event',
      'level',
      'port',
      'requestId',
      'service',
      'ts',
      'version',
    ]);
    expect(announcement?.['service']).toBe(SERVICE_ID);
    expect(announcement?.['version']).toBe(SERVICE_VERSION);
    expect(announcement?.['port']).toBe(port);
    expect(announcement?.['environment']).toBe('test');
    expect(capture.lines.join('')).not.toContain(SIGNING_SECRET);
  });

  it('refuses to start when the port cannot be bound', async () => {
    const server = createServer();
    await new Promise<void>((resolve, reject) => {
      server.on('error', reject);
      server.listen({ port: 0, exclusive: true }, () => resolve());
    });
    const port = (server.address() as AddressInfo).port;
    const exit = jest.fn();
    const destroy = jest.spyOn(JobScheduler.prototype, 'onModuleDestroy');

    try {
      const failure = await startService({
        env: completeEnvironment(port),
        exit,
      }).catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(BindRefused);
      expect((failure as BindRefused).port).toBe(port);
      expect(exit).not.toHaveBeenCalled();
      expect(destroy).toHaveBeenCalled();
    } finally {
      destroy.mockRestore();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('drains and reports success when it is asked to stop', async () => {
    const port = await reserveFreePort();
    const exit = jest.fn();

    const service = await startService({ env: completeEnvironment(port), exit });
    started.push(service);

    service.stop();
    await waitFor(() => exit.mock.calls.length > 0);

    expect(exit).toHaveBeenCalledWith(0);
  });
});
