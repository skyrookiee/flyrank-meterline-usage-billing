import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { captureLogLines, parseLogLines, waitForEventLines } from '../helpers/log-capture';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                     
  
                                                                                              
                                                                                              
                                                                                            
                                           
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';
const EMAIL = 'keyed@example.com';

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: {
      readonly fields?: readonly { readonly field: string; readonly reason: string }[];
    };
  };
}

describe('the idempotency key and the request fingerprint', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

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
        MIGRATIONS_DIR: MIGRATIONS,
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    await request(server)
      .post('/v1/auth/register')
      .send({ email: EMAIL, password: PASSWORD, tenantName: 'Keyed Co' });
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-MTR-01 refuses a key it cannot use, and names the field', async () => {
    const unusable: readonly { readonly label: string; readonly key: string }[] = [
      { label: 'an empty key', key: '' },
      { label: 'a key of only whitespace', key: '   ' },
      { label: 'an over-long key', key: 'a'.repeat(256) },
      { label: 'a key carrying a control character', key: 'key\tone' },
    ];

    for (const attempt of unusable) {
      const response = await request(server)
        .post('/v1/auth/register')
        .set('Idempotency-Key', attempt.key)
        .send({ email: 'refused@example.com', password: PASSWORD, tenantName: 'Refused Co' });
      const body = response.body as FailureBody;

      console.log(`the answer for ${attempt.label}`, body);

      expect(response.status).toBe(400);
      expect(body.error.code).toBe('INVALID_IDEMPOTENCY_KEY');
      expect(body.error.details?.fields?.map((field) => field.field)).toEqual(['Idempotency-Key']);
      expect(body.error.requestId).toBe(response.headers['x-request-id']);
    }
  });

  it('refuses the key before the handler runs, so nothing is created', async () => {
    const response = await request(server)
      .post('/v1/auth/register')
      .set('Idempotency-Key', 'a key\twith a tab')
      .send({ email: 'never-created@example.com', password: PASSWORD, tenantName: 'Never Co' });

    expect(response.status).toBe(400);

    const stored = await application.query(
      'SELECT count(*)::int AS count FROM users WHERE email = $1',
      ['never-created@example.com'],
    );
    const tenants = await application.query('SELECT count(*)::int AS count FROM tenants');

    expect(stored.rows[0]?.['count']).toBe(0);
    expect(tenants.rows[0]?.['count']).toBe(1);
  });

  it('demands no key of a route that is not billable', async () => {
    const response = await request(server)
      .post('/v1/auth/login')
      .send({ email: EMAIL, password: PASSWORD });

    expect(response.status).toBe(200);
  });

  it('writes the key and the fingerprint into the request line', async () => {
    const capture = captureLogLines();
    try {
      await request(server)
        .post('/v1/auth/login')
        .set('Idempotency-Key', 'K-42_caller.chosen')
        .send({ email: EMAIL, password: PASSWORD });
      await waitForEventLines(capture, 'http.request', 1);
    } finally {
      capture.restore();
    }

    const lines = parseLogLines(capture.lines).filter((line) => line.event === 'http.request');

    console.log('the line the service wrote', lines);

    expect(lines).toHaveLength(1);
    expect(lines[0]?.['idempotencyKey']).toBe('K-42_caller.chosen');
    expect(lines[0]?.['fingerprint']).toMatch(/^[0-9a-f]{64}$/);
  });

  it('writes the failure and the fingerprint into the line of a refusal', async () => {
    const capture = captureLogLines();
    try {
      await request(server)
        .post('/v1/auth/login')
        .set('Idempotency-Key', '   ')
        .send({ email: EMAIL, password: PASSWORD });
      await waitForEventLines(capture, 'http.request', 1);
    } finally {
      capture.restore();
    }

    const lines = parseLogLines(capture.lines).filter((line) => line.event === 'http.request');

    expect(lines).toHaveLength(1);
    expect(lines[0]?.['errorCode']).toBe('INVALID_IDEMPOTENCY_KEY');
    expect(lines[0]?.['fingerprint']).toMatch(/^[0-9a-f]{64}$/);
    expect(lines[0]?.['idempotencyKey']).toBeUndefined();
  });

  it('gives two deliveries of one request the same fingerprint, and another request another', async () => {
    const capture = captureLogLines();
    try {
      await request(server)
        .post('/v1/auth/login')
        .set('Idempotency-Key', 'k-1')
        .send({ email: EMAIL, password: PASSWORD });
      await request(server)
        .post('/v1/auth/login')
        .set('Idempotency-Key', 'k-2')
        .send({ email: EMAIL, password: PASSWORD });
      await request(server)
        .post('/v1/auth/login')
        .set('Idempotency-Key', 'k-3')
        .send({ email: EMAIL, password: 'another password' });
      await waitForEventLines(capture, 'http.request', 3);
    } finally {
      capture.restore();
    }

    const lines = parseLogLines(capture.lines).filter((line) => line.event === 'http.request');

    expect(lines).toHaveLength(3);
    expect(lines[0]?.['idempotencyKey']).toBe('k-1');
    expect(lines[1]?.['idempotencyKey']).toBe('k-2');
    expect(lines[0]?.['fingerprint']).toBe(lines[1]?.['fingerprint']);
    expect(lines[2]?.['fingerprint']).not.toBe(lines[0]?.['fingerprint']);
  });

  it('gives a request whose body differs only in its whitespace the same fingerprint', async () => {
    const capture = captureLogLines();
    try {
      await request(server)
        .post('/v1/auth/login')
        .set('Content-Type', 'application/json')
        .set('Idempotency-Key', 'k-4')
        .send('{\n  "email": "' + EMAIL + '",\n  "password": "' + PASSWORD + '"\n}');
      await request(server)
        .post('/v1/auth/login')
        .set('Idempotency-Key', 'k-5')
        .send({ email: EMAIL, password: PASSWORD });
      await waitForEventLines(capture, 'http.request', 2);
    } finally {
      capture.restore();
    }

    const lines = parseLogLines(capture.lines).filter((line) => line.event === 'http.request');

    expect(lines).toHaveLength(2);
    expect(lines[0]?.['fingerprint']).toBe(lines[1]?.['fingerprint']);
  });
});
