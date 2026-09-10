import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import type { ErrorResponseBody } from '../../src/errors/catalogue';
import { reserveFreePort } from '../helpers/app-process';
import { captureLogLines, waitForLogLines } from '../helpers/log-capture';

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const SAFE_IDENTIFIER = '01J9Z3K7QW8E2M4N6P8R0S2T4V';

   
                                               
  
                                                                                        
                                                                          
   
const DATABASE_URL =
  'postgresql://meterline:meterline-test-database-password@127.0.0.1:5432/meterline';

describe('the running service', () => {
  let service: RunningService;
  let server: Server;

  beforeAll(async () => {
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
        DATABASE_URL,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await service.app.close().catch(() => undefined);
  });

  it('E2E-OPS-02 answers a failing request with the identifier in the header, the log line and the body', async () => {
    const capture = captureLogLines();

    const response = await request(server)
      .get('/no-such-route')
      .set('X-Request-Id', SAFE_IDENTIFIER);
    const lines = await waitForLogLines(capture, 1);
    capture.restore();
    const body = response.body as ErrorResponseBody;

    expect(response.status).toBe(404);
    expect(response.headers['x-request-id']).toBe(SAFE_IDENTIFIER);
    expect(body.error.requestId).toBe(SAFE_IDENTIFIER);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.['requestId']).toBe(SAFE_IDENTIFIER);
    expect(lines[0]?.['event']).toBe('http.request');
    expect(lines[0]?.['level']).toBe('info');
    expect(lines[0]?.['method']).toBe('GET');
    expect(lines[0]?.['status']).toBe(404);
  });

  it('replaces an unsafe identifier and writes it nowhere', async () => {
    const capture = captureLogLines();

    const response = await request(server).get('/no-such-route').set('X-Request-Id', 'not-safe!');
    const lines = await waitForLogLines(capture, 1);
    capture.restore();
    const body = response.body as ErrorResponseBody;

    const written = [
      JSON.stringify(response.headers),
      JSON.stringify(response.body),
      capture.lines.join(''),
    ].join('');

    expect(response.headers['x-request-id']).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(body.error.requestId).toBe(response.headers['x-request-id']);
    expect(lines[0]?.['requestId']).toBe(response.headers['x-request-id']);
    expect(written).not.toContain('not-safe!');
  });

  it('E2E-OPS-05 keeps a credential out of the log line and out of the response', async () => {
    const capture = captureLogLines();

    const response = await request(server)
      .post('/no-such-route')
      .set('Authorization', 'Bearer a-bearer-credential')
      .send({
        password: 'a-password',
        apiKey: 'an-api-key',
        providerPayload: 'a-raw-provider-payload',
      });
    const lines = await waitForLogLines(capture, 1);
    capture.restore();

    const written = [JSON.stringify(response.body), capture.lines.join('')].join('');

    expect(written).not.toContain('a-bearer-credential');
    expect(written).not.toContain('a-password');
    expect(written).not.toContain('an-api-key');
    expect(written).not.toContain('a-raw-provider-payload');
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toHaveProperty('body');
  });
});
