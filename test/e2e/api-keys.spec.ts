import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                   
  
                                                                                         
                                                                                      
                        
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PASSWORD = 'correct horse battery staple';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

interface KeyBody {
  readonly key: string;
  readonly prefix: string;
  readonly name: string;
}

describe('the API keys and the rate limit', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let session: SessionBody;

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
        RATE_LIMIT_PER_MINUTE: '5',
        RATE_LIMIT_BURST: '5',
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    session = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'keys@example.com', password: PASSWORD, tenantName: 'Keys Co' })
    ).body as SessionBody;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('INV-02 shows a key once and keeps only its digest', async () => {
    const answer = await request(server)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ name: 'the billing job', scopes: ['meter'] });
    const body = answer.body as KeyBody;

    console.log('the key', body.prefix, body.name);

    expect(answer.status).toBe(201);
    expect(body.key.startsWith('ml_live_')).toBe(true);
    expect(body.name).toBe('the billing job');

    const stored = await application.query('SELECT key_hash FROM api_keys WHERE prefix = $1', [
      body.prefix,
    ]);
    expect(String(stored.rows[0]?.['key_hash'])).not.toContain(body.key);
  });

  it('INV-02 lets a key call the service as its tenant', async () => {
    const created = (
      await request(server)
        .post('/v1/api-keys')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .send({ name: 'the meter' })
    ).body as KeyBody;

    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${created.key}`)
      .set('Idempotency-Key', 'key-meter-1')
      .send({});

    console.log('the metered answer', metered.status);

    expect(metered.status).toBe(201);

    const events = await application.query(
      'SELECT count(*) AS total FROM usage_events WHERE tenant_id = $1',
      [session.tenant.id],
    );
    expect(Number(events.rows[0]?.['total'])).toBe(1);
  });

  it('INV-02 refuses a key that was revoked', async () => {
    const created = (
      await request(server)
        .post('/v1/api-keys')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .send({ name: 'the short-lived one' })
    ).body as KeyBody;

    const list = await request(server)
      .get('/v1/api-keys')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const found = (list.body as { items: { id: string; prefix: string }[] }).items.find(
      (item) => item.prefix === created.prefix,
    );

    expect(found).toBeDefined();

    const revoked = await request(server)
      .delete(`/v1/api-keys/${found?.id ?? ''}`)
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(revoked.status).toBe(200);

    const answer = await request(server)
      .get('/v1/usage')
      .set('Authorization', `Bearer ${created.key}`);

    console.log('the answer of a revoked key', answer.status);

    expect(answer.status).toBe(401);
  });

  it('INV-02 answers a caller that has spent its allowance with 429', async () => {
                                                                                     
                                                
    const other = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'greedy@example.com', password: PASSWORD, tenantName: 'Greedy Co' })
    ).body as SessionBody;

    const created = (
      await request(server)
        .post('/v1/api-keys')
        .set('Authorization', `Bearer ${other.accessToken}`)
        .send({ name: 'the greedy one' })
    ).body as KeyBody;

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const answer = await request(server)
        .get('/v1/usage')
        .set('Authorization', `Bearer ${created.key}`);
      statuses.push(answer.status);
      if (answer.status === 429) {
        const body = answer.body as {
          error: { code: string; details?: { retryAfterSeconds?: number } };
        };
        console.log('the refusal', body.error.code, body.error.details);

        expect(body.error.code).toBe('RATE_LIMITED');
        expect(body.error.details?.['retryAfterSeconds']).toEqual(expect.any(Number));
      }
    }

    expect(statuses).toContain(429);
  });

  it('INV-02 refuses a key that was never made', async () => {
    const answer = await request(server)
      .get('/v1/usage')
      .set('Authorization', 'Bearer ml_live_00000000_nothing-like-this');

    console.log('the answer of an unknown key', answer.status);

    expect(answer.status).toBe(401);
  });
});
