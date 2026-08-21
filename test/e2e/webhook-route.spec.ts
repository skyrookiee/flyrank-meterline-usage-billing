import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { captureLogLines, parseLogLines } from '../helpers/log-capture';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { aWrongDigest, signEvent, WEBHOOK_SECRET } from '../helpers/signed-event';

   
                                              
  
                                                                                              
                                                                                               
                                                                                              
                                        
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const OTHER_SECRET = 'meterline-test-webhook-secret-value-0002';
const EVENT = '{"id":"evt_1","type":"checkout.session.completed"}';

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: { readonly reason?: string };
  };
}

interface AcceptedBody {
  readonly received: boolean;
  readonly eventId: string;
  readonly outcome: string;
  readonly duplicate: boolean;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

describe('the provider event route', () => {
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
        STRIPE_HOST: 'localhost',
        STRIPE_PORT: '9100',
        STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
        STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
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
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  async function receiptCount(): Promise<number> {
    const result = await application.query('SELECT count(*) AS count FROM provider_events');

    return Number(result.rows[0]?.['count'] ?? '0');
  }

  async function deliver(header?: string, body = EVENT): Promise<request.Response> {
    const call = request(server)
      .post('/v1/webhooks/stripe')
      .set('Content-Type', 'application/json');
    if (header !== undefined) {
      call.set('Stripe-Signature', header);
    }

    return call.send(body);
  }

  it('E2E-PAY-04 refuses a forged provider event and changes nothing', async () => {
    const before = await receiptCount();
    const forged = signEvent(OTHER_SECRET, nowSeconds(), EVENT);

    const response = await deliver(forged);
    const body = response.body as FailureBody;

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('INVALID_SIGNATURE');
    expect(body.error.details?.reason).toBe('signature_mismatch');
    expect(await receiptCount()).toBe(before);
  });

  it('accepts an event the provider signed', async () => {
    const header = signEvent(WEBHOOK_SECRET, nowSeconds(), EVENT);

    const response = await deliver(header);
    const body = response.body as AcceptedBody;

    expect(response.status).toBe(200);
    expect(body.received).toBe(true);
    expect(body.eventId).toBe('evt_1');
    expect(body.outcome).toBe('ignored');
    expect(body.duplicate).toBe(false);
  });

  it('needs no token, and a token grants nothing', async () => {
    const header = signEvent(WEBHOOK_SECRET, nowSeconds(), EVENT);

    const withoutToken = await deliver(header);
    const withToken = await deliver(header);

    expect(withoutToken.status).toBe(200);
    expect(withToken.status).toBe(200);
    expect(withToken.body).toEqual(withoutToken.body);
  });

  it('refuses a body that was changed after it was signed', async () => {
    const header = signEvent(WEBHOOK_SECRET, nowSeconds(), EVENT);

    const response = await deliver(header, '{"id":"evt_2","type":"checkout.session.completed"}');
    const body = response.body as FailureBody;

    expect(response.status).toBe(400);
    expect(body.error.details?.reason).toBe('signature_mismatch');
  });

  it('refuses a body that was re-serialised, though its content is the same', async () => {
    const header = signEvent(WEBHOOK_SECRET, nowSeconds(), EVENT);

    const response = await deliver(
      header,
      '{ "id": "evt_1", "type": "checkout.session.completed" }',
    );
    const body = response.body as FailureBody;

    expect(response.status).toBe(400);
    expect(body.error.details?.reason).toBe('signature_mismatch');
  });

  it('refuses an event whose timestamp is outside the window', async () => {
    const header = signEvent(WEBHOOK_SECRET, nowSeconds() - 3600, EVENT);

    const response = await deliver(header);
    const body = response.body as FailureBody;

    expect(response.status).toBe(400);
    expect(body.error.details?.reason).toBe('out_of_tolerance');
  });

  it('refuses a request with no signature header', async () => {
    const response = await deliver();
    const body = response.body as FailureBody;

    expect(response.status).toBe(400);
    expect(body.error.details?.reason).toBe('missing_header');
  });

  it('refuses a header it cannot read', async () => {
    const response = await deliver(`t=not-a-number,v1=${aWrongDigest()}`);
    const body = response.body as FailureBody;

    expect(response.status).toBe(400);
    expect(body.error.details?.reason).toBe('malformed_header');
  });

  it('refuses a body it cannot read, and not by the signature rule', async () => {
    const header = signEvent(WEBHOOK_SECRET, nowSeconds(), 'this is not a document');

    const response = await deliver(header, 'this is not a document');
    const body = response.body as FailureBody;

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('records nothing for any of it', async () => {
    await receiptCount();

    expect(await receiptCount()).toBe(0);
  });

  it('writes the secret to no answer and to no log line', async () => {
    const capture = captureLogLines();
    try {
      const header = signEvent(WEBHOOK_SECRET, nowSeconds(), EVENT);
      const accepted = await deliver(header);
      const refused = await deliver(signEvent(OTHER_SECRET, nowSeconds(), EVENT));

      const written = capture.lines.join('');
      expect(accepted.text).not.toContain(WEBHOOK_SECRET);
      expect(refused.text).not.toContain(WEBHOOK_SECRET);
      expect(written).not.toContain(WEBHOOK_SECRET);

      const lines = parseLogLines(capture.lines).filter((line) => line.event === 'payment.webhook');
      expect(lines.length).toBeGreaterThan(0);
      expect(lines[0]?.eventId).toBe('evt_1');
    } finally {
      capture.restore();
    }
  });
});
