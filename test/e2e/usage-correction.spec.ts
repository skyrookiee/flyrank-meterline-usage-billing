import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { AccessTokenService } from '../../src/identity/access-token';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                      
  
                                                                                          
                                                                                       
                                                                                  
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PASSWORD = 'correct horse battery staple';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

interface SessionBody {
  readonly accessToken: string;
  readonly user: { readonly id: string };
  readonly tenant: { readonly id: string };
}

interface CorrectionBody {
  readonly id: string;
  readonly eventId: string;
  readonly dimension: string;
  readonly quantityDelta: number;
  readonly costNanoDelta: number;
  readonly reason: string;
}

describe('the correction of a recorded event', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let session: SessionBody;
  let eventId: string;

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

    session = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'correction@example.com', password: PASSWORD, tenantName: 'Correction Co' })
    ).body as SessionBody;

    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('Idempotency-Key', 'correction-1')
      .send({});
    const body = metered.body as { usageEvent?: { id?: string } };
    eventId = body.usageEvent?.id ?? '';
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('COR-01 records the correction and moves the figures of the period', async () => {
    const before = (
      await request(server).get('/v1/usage').set('Authorization', `Bearer ${session.accessToken}`)
    ).body as { totals: { costNano: number } };

    const answer = await request(server)
      .post(`/v1/usage/events/${eventId}/correct`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({
        quantityDelta: -1,
        costNanoDelta: -2_000_000,
        reason: 'the request was billed twice',
      });
    const body = answer.body as CorrectionBody;

    console.log('the correction', answer.status, JSON.stringify(body));

    expect(answer.status).toBe(201);
    expect(body.eventId).toBe(eventId);
    expect(body.dimension).toBe('api_call');
    expect(body.quantityDelta).toBe(-1);
    expect(body.costNanoDelta).toBe(-2_000_000);
    expect(body.reason).toBe('the request was billed twice');

    const after = (
      await request(server).get('/v1/usage').set('Authorization', `Bearer ${session.accessToken}`)
    ).body as { totals: { costNano: number } };

    console.log('the total before', before.totals.costNano, 'and after', after.totals.costNano);

    expect(after.totals.costNano).toBe(before.totals.costNano - 2_000_000);
  });

  it('COR-01 leaves the recorded event itself alone', async () => {
    const answer = await request(server)
      .get(`/v1/usage/events/${eventId}`)
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as { quantity: number; costNano: number };

    console.log('the event', answer.status, JSON.stringify(body));

    expect(answer.status).toBe(200);
    expect(body.quantity).toBe(1);
    expect(body.costNano).toBe(2_000_000);
  });

  it('COR-01 refuses a correction that changes nothing', async () => {
    const answer = await request(server)
      .post(`/v1/usage/events/${eventId}/correct`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ quantityDelta: 0, costNanoDelta: 0, reason: 'a mistake of nothing' });

    console.log('the answer of a correction that changes nothing', answer.status);

    expect(answer.status).toBe(400);
  });

  it('COR-01 refuses a correction without a reason', async () => {
    const answer = await request(server)
      .post(`/v1/usage/events/${eventId}/correct`)
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ quantityDelta: -1, costNanoDelta: -2_000_000 });

    console.log('the answer of a correction without a reason', answer.status);

    expect(answer.status).toBe(400);
  });

  it('COR-01 refuses a correction to an event of another tenant', async () => {
    const other = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'correction-two@example.com', password: PASSWORD, tenantName: 'Other Co' })
    ).body as SessionBody;

    const answer = await request(server)
      .post(`/v1/usage/events/${eventId}/correct`)
      .set('Authorization', `Bearer ${other.accessToken}`)
      .send({ quantityDelta: -1, costNanoDelta: -2_000_000, reason: 'not my event' });

    console.log('the answer of another tenant', answer.status);

    expect(answer.status).toBe(404);
  });

  it('COR-01 refuses a correction from a member', async () => {
    const member = new AccessTokenService(SIGNING_SECRET, 3600, {
      now: () => new Date(),
    }).issue(session.user.id, session.tenant.id, 'member');

    const answer = await request(server)
      .post(`/v1/usage/events/${eventId}/correct`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ quantityDelta: -1, costNanoDelta: -2_000_000, reason: 'not mine to make' });

    console.log('the answer of a member', answer.status);

    expect(answer.status).toBe(403);
  });

  it('COR-01 audits the correction', async () => {
    const answer = await request(server)
      .get('/v1/audit')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as { items: readonly { action: string; targetId: string }[] };

    console.log(
      'the audit',
      body.items.map((item) => item.action),
    );

    expect(body.items.some((item) => item.action === 'usage.corrected')).toBe(true);
  });
});
