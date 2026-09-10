import { createHmac } from 'node:crypto';
import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { SYSTEM_CLOCK } from '../../src/clock';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { AccessTokenService } from '../../src/identity/access-token';
import { reserveFreePort } from '../helpers/app-process';
import { captureLogLines, waitForLogLines } from '../helpers/log-capture';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                     
  
                                                                                           
                                                                                             
                                                                       
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const LIFETIME = 86_400;
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';

interface SessionBody {
  readonly accessToken: string;
  readonly tokenType: string;
  readonly expiresIn: number;
  readonly user: { readonly id: string; readonly email: string; readonly role: string };
  readonly tenant: { readonly id: string; readonly name: string; readonly slug: string };
}

                                                                  
function payloadOf(token: string): Record<string, unknown> {
  const body = token.split('.')[1] as string;
  return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
}

describe('the token the service hands out', () => {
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
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-IDN-02 carries exactly the five claims, and they agree with the body it came with', async () => {
    const response = await request(server)
      .post('/v1/auth/register')
      .send({ email: 'token-proof@example.com', password: PASSWORD, tenantName: 'Token Proof Co' });
    const body = response.body as SessionBody;
    const claims = payloadOf(body.accessToken);

    console.log('the token answer', {
      tokenType: body.tokenType,
      expiresIn: body.expiresIn,
      claims,
    });

    expect(response.status).toBe(201);
    expect(Object.keys(claims).sort()).toEqual(['exp', 'iat', 'role', 'sub', 'tid']);
    expect(claims['sub']).toBe(body.user.id);
    expect(claims['tid']).toBe(body.tenant.id);
    expect(claims['role']).toBe(body.user.role);
    expect((claims['exp'] as number) - (claims['iat'] as number)).toBe(LIFETIME);
    expect(body.expiresIn).toBe(LIFETIME);
    expect(body.tokenType).toBe('Bearer');
  });

  it('verifies with the configured secret and with nothing else', async () => {
    const response = await request(server)
      .post('/v1/auth/login')
      .send({ email: 'token-proof@example.com', password: PASSWORD });
    const body = response.body as SessionBody;

    const tokens = new AccessTokenService(SIGNING_SECRET, LIFETIME, SYSTEM_CLOCK);
    const verified = tokens.verify(body.accessToken);

    expect(verified.sub).toBe(body.user.id);
    expect(verified.tid).toBe(body.tenant.id);
    expect(verified.role).toBe(body.user.role);

    const [head, payload, signature] = body.accessToken.split('.') as [string, string, string];
    expect(signature).toBe(
      createHmac('sha256', SIGNING_SECRET).update(`${head}.${payload}`).digest('base64url'),
    );
  });

  it('refuses a token signed with a different secret', async () => {
    const response = await request(server)
      .post('/v1/auth/login')
      .send({ email: 'token-proof@example.com', password: PASSWORD });
    const body = response.body as SessionBody;

    const other = new AccessTokenService(
      'meterline-test-signing-secret-value-9999',
      LIFETIME,
      SYSTEM_CLOCK,
    );

    expect(() => other.verify(body.accessToken)).toThrow();
  });

  it('writes neither the token nor the secret into a log line', async () => {
    const capture = captureLogLines();
    try {
      const registration = await request(server)
        .post('/v1/auth/register')
        .send({ email: 'log-proof@example.com', password: PASSWORD, tenantName: 'Log Proof Co' });
      const login = await request(server)
        .post('/v1/auth/login')
        .send({ email: 'log-proof@example.com', password: PASSWORD });

      const token = (registration.body as SessionBody).accessToken;
      await waitForLogLines(capture, 2);

      expect((login.body as SessionBody).accessToken).toBeTruthy();
      expect(capture.lines.length).toBeGreaterThan(0);
      for (const line of capture.lines) {
        expect(line).not.toContain(token);
        expect(line).not.toContain(SIGNING_SECRET);
      }
    } finally {
      capture.restore();
    }
  });

  it('holds no token in the store', async () => {
    const response = await request(server)
      .post('/v1/auth/login')
      .send({ email: 'token-proof@example.com', password: PASSWORD });
    const token = (response.body as SessionBody).accessToken;

    const columns = await application.query(
      `SELECT table_name, column_name
         FROM information_schema.columns
        WHERE table_schema = 'public'
          AND (column_name ILIKE '%access_token%'
            OR column_name ILIKE '%refresh_token%'
            OR column_name ILIKE '%session_token%'
            OR column_name ILIKE '%jwt%'
            OR column_name ILIKE '%bearer%')`,
    );
    expect(columns.rows).toEqual([]);

    const text = await application.query(
      `SELECT table_name, column_name
         FROM information_schema.columns
        WHERE table_schema = 'public'
          AND data_type IN ('text', 'character varying', 'citext')`,
    );
    const scans = text.rows.map((row) => {
      const table = String(row['table_name']);
      const column = String(row['column_name']);
      return `SELECT count(*)::int AS found FROM "${table}" WHERE position($1 in "${column}") > 0`;
    });
    const answer = await application.query(
      `SELECT coalesce(sum(found), 0)::int AS found FROM (${scans.join(' UNION ALL ')}) AS scanned`,
      [token],
    );
    expect(answer.rows[0]).toEqual({ found: 0 });
  });
});
