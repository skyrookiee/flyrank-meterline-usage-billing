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

interface AuditItem {
  readonly action: string;
  readonly actorType: string;
  readonly targetType: string;
  readonly tenantId: string | null;
}

describe('the audit of what was done', () => {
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
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    session = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'audit@example.com', password: PASSWORD, tenantName: 'Audit Co' })
    ).body as SessionBody;
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('AUD-01 records what the owner did', async () => {
    const created = await request(server)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ name: 'the audited key' });

    expect(created.status).toBe(201);

    const answer = await request(server)
      .get('/v1/audit')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as { items: readonly AuditItem[] };

    console.log('the audit', body.items);

    expect(answer.status).toBe(200);
    expect(body.items.length).toBeGreaterThan(0);

    const record = body.items.find((item) => item.action === 'api_key.created');
    expect(record).toBeDefined();
    expect(record?.actorType).toBe('owner');
    expect(record?.targetType).toBe('api_key');
    expect(record?.tenantId).toBe(session.tenant.id);
  });

  it('AUD-01 records the revocation of a key', async () => {
    const created = await request(server)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ name: 'the key that is revoked' });
    const key = created.body as { prefix: string };

    const list = await request(server)
      .get('/v1/api-keys')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const found = (list.body as { items: { id: string; prefix: string }[] }).items.find(
      (item) => item.prefix === key.prefix,
    );

    const revoked = await request(server)
      .delete(`/v1/api-keys/${found?.id ?? ''}`)
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(revoked.status).toBe(200);

    const answer = await request(server)
      .get('/v1/audit')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as { items: readonly AuditItem[] };

    console.log(
      'the audit',
      body.items.map((item) => item.action),
    );

    expect(body.items.map((item) => item.action)).toContain('api_key.revoked');
  });

  it('AUD-01 keeps the records of one tenant away from another', async () => {
    const other = (
      await request(server)
        .post('/v1/auth/register')
        .send({ email: 'audit-two@example.com', password: PASSWORD, tenantName: 'Audit Two Co' })
    ).body as SessionBody;

    const answer = await request(server)
      .get('/v1/audit')
      .set('Authorization', `Bearer ${other.accessToken}`);
    const body = answer.body as { items: readonly AuditItem[] };

    console.log('the audit of the other tenant', body.items);

    expect(answer.status).toBe(200);
    expect(body.items).toHaveLength(0);
  });

  it('AUD-01 refuses the audit to a member', async () => {
    const member = new AccessTokenService(SIGNING_SECRET, 3600, {
      now: () => new Date(),
    }).issue(session.user.id, session.tenant.id, 'member');

    const answer = await request(server)
      .get('/v1/audit')
      .set('Authorization', `Bearer ${member.token}`);

    console.log('the answer of a member', answer.status);

    expect(answer.status).toBe(403);
  });
});
