import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { SERVICE_ID, SERVICE_VERSION } from '../../src/service-identity';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');

interface LivenessAnswer {
  readonly status: string;
  readonly service: string;
  readonly version: string;
  readonly uptimeSeconds: number;
}

interface CheckAnswer {
  readonly status: string;
  readonly latencyMs?: number;
}

interface ReadinessAnswer {
  readonly status: string;
  readonly checks: Record<string, CheckAnswer>;
}

describe('the health routes of the running service', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;

  beforeAll(async () => {
    database = startTestDatabase();
    const port = await reserveFreePort();
    service = await startService({
      env: {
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
        DATABASE_URL: database.url,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-OPS-01 answers liveness without a credential', async () => {
    const response = await request(server).get('/health');
    const body = response.body as LivenessAnswer;

    expect(response.status).toBe(200);
    expect(body.status).toBe('ok');
    expect(body.service).toBe(SERVICE_ID);
    expect(body.version).toBe(SERVICE_VERSION);
    expect(typeof body.uptimeSeconds).toBe('number');
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('answers readiness with the database it checked', async () => {
    const response = await request(server).get('/health/ready');
    const body = response.body as ReadinessAnswer;

    expect(response.status).toBe(200);
    expect(body.status).toBe('ok');
    expect(Object.keys(body.checks)).toEqual(['database']);
    expect(body.checks['database']?.status).toBe('ok');
    expect(typeof body.checks['database']?.latencyMs).toBe('number');
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('discloses nothing the service keeps to itself', async () => {
    const liveness = await request(server).get('/health');
    const readiness = await request(server).get('/health/ready');

    for (const answer of [liveness.text, readiness.text]) {
      expect(answer).not.toMatch(/JWT_SECRET|DATABASE_URL|OPENAI|STRIPE/i);
      expect(answer).not.toMatch(/[A-Za-z]:\\|\/home\/|\/root\//);
      expect(answer).not.toContain('meterline-test-signing-secret');
      expect(answer).not.toContain('meterline-test-database-password');
    }
  });
});
