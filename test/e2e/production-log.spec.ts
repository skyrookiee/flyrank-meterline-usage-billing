import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { reserveFreePort } from '../helpers/app-process';
import { captureLogLines, waitForLogLines } from '../helpers/log-capture';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');

   
                                   
  
                                                                                           
                                                                                            
                                                                                          
                     
   
describe('the log of a production service', () => {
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
        PAYMENT_PROVIDER: 'stripe',
        STRIPE_HOST: 'localhost',
        STRIPE_PORT: '9100',
        STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
        STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
        STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
        PUBLIC_BASE_URL: 'http://localhost:3200',
        PORT: String(port),
        NODE_ENV: 'production',
        DATABASE_URL: database.url,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;
  }, 120_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-REL-51 writes the announcement and the line of a request', async () => {
    const capture = captureLogLines();

    try {
      await request(server).get('/health').expect(200);
    } finally {
      capture.restore();
    }

    const lines = await waitForLogLines(capture, 1);
    const events = lines.map((line) => line['event']);

    expect(events).toContain('http.request');

    const request_ = lines.find((line) => line['event'] === 'http.request');

    expect(request_?.['method']).toBe('GET');
    expect(request_?.['route']).toBe('/health');
    expect(request_?.['status']).toBe(200);
    expect(request_?.['level']).toBe('info');
  });
});
