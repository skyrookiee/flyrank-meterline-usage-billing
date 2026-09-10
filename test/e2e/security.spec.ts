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

   
                      
  
                                                                                             
                                                                                              
                                                                                           
                                                                                    
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';

const MINIMUM_LENGTH = 12;

const MAXIMUM_LENGTH = 200;

const TOKEN_LIFETIME_SECONDS = 86_400;

interface SessionBody {
  readonly accessToken: string;
  readonly user: { readonly id: string; readonly email: string };
  readonly tenant: { readonly id: string };
  readonly subscription: { readonly planCode: string };
}

interface FailureBody {
  readonly error: { readonly code: string; readonly message: string };
}

describe('the security sweep', () => {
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
        DATABASE_STATEMENT_TIMEOUT_MS: '30000',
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

  it('E2E-SEC-01 keeps the credential a hash and never the password', async () => {
    const session = await register('Hash Co', `hash-${Date.now()}@example.com`);

    const stored = await application.query('SELECT password_hash FROM users WHERE id = $1', [
      session.user.id,
    ]);
    const hash = String(stored.rows[0]?.['password_hash']);

    console.log('the stored credential', hash.slice(0, 24));

                                                           
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain(PASSWORD);

    const login = await request(server)
      .post('/v1/auth/login')
      .send({ email: session.user.email, password: PASSWORD });
    expect(login.status).toBe(200);
    expect((login.body as SessionBody).accessToken).toEqual(expect.any(String));

                                                                         
    const shortest = 'a'.repeat(MINIMUM_LENGTH);
    const longest = 'b'.repeat(MAXIMUM_LENGTH);
    const tooShort = 'c'.repeat(MINIMUM_LENGTH - 1);
    const tooLong = 'd'.repeat(MAXIMUM_LENGTH + 1);

    for (const [label, password] of [
      ['the shortest password the policy allows', shortest],
      ['the longest password the policy allows', longest],
    ] as const) {
      const answer = await registerResponse(
        `${label} Co`,
        `bound-${label.length}-${Date.now()}@example.com`,
        password,
      );
      expect(answer.status).toBe(201);
    }

    for (const [label, password] of [
      ['one character under the minimum', tooShort],
      ['one character over the maximum', tooLong],
      ['a password on the common list', 'password'],
    ] as const) {
      const answer = await registerResponse(
        `${label} Co`,
        `refused-${label.length}-${Date.now()}@example.com`,
        password,
      );
      const body = answer.body as FailureBody;

      console.log(`the answer to ${label}`, body);

      expect(answer.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('E2E-SEC-02 issues a token that says who it is for and refuses every wrong one the same way', async () => {
    const session = await register('Token Co', `token-${Date.now()}@example.com`);

    const [header, payload, signature] = session.accessToken.split('.');
    const claims = JSON.parse(Buffer.from(payload ?? '', 'base64url').toString('utf8')) as {
      readonly sub?: string;
      readonly tid?: string;
      readonly role?: string;
      readonly iat?: number;
      readonly exp?: number;
    };
    const algorithm = JSON.parse(Buffer.from(header ?? '', 'base64url').toString('utf8')) as {
      readonly alg?: string;
    };

    console.log('the claims the token carries', claims);

    expect(algorithm.alg).toBe('HS256');
    expect(signature).toEqual(expect.any(String));
    expect(claims.sub).toBe(session.user.id);
    expect(claims.tid).toBe(session.tenant.id);
    expect(claims.role).toBe('owner');
    expect((claims.exp ?? 0) - (claims.iat ?? 0)).toBe(TOKEN_LIFETIME_SECONDS);

                                                        
    const answers: FailureBody[] = [];
    for (const token of [
      undefined,
      'Bearer',
      'Bearer not-a-token',
      `Bearer ${session.accessToken.slice(0, -4)}aaaa`,
    ]) {
      const call = request(server).get('/v1/auth/me');
      if (token !== undefined) {
        call.set('Authorization', token);
      }
      const answer = await call;
      answers.push(answer.body as FailureBody);

      expect(answer.status).toBe(401);
    }

    for (const answer of answers) {
      expect(answer.error.code).toBe('UNAUTHORIZED');
      expect(answer.error.message).toBe(answers[0]?.error.message);
    }
  });

  it("E2E-SEC-03 keeps one tenant out of another tenant's reads", async () => {
    const first = await register('Scope One Co', `scope-one-${Date.now()}@example.com`);
    const second = await register('Scope Two Co', `scope-two-${Date.now()}@example.com`);

    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${first.accessToken}`)
      .set('Idempotency-Key', `scope-${Date.now()}`)
      .send({});
    expect(metered.status).toBe(201);

                                                       
    const events = await request(server)
      .get('/v1/usage/events?limit=100')
      .set('Authorization', `Bearer ${first.accessToken}`);
    const items = (events.body as { readonly items: readonly { readonly id: string }[] }).items;

    expect(items.length).toBeGreaterThan(0);

                                                    
    const otherEvents = await request(server)
      .get('/v1/usage/events?limit=100')
      .set('Authorization', `Bearer ${second.accessToken}`);
    const otherItems = (otherEvents.body as { readonly items: readonly { readonly id: string }[] })
      .items;

    expect(otherItems).toHaveLength(0);
    expect(JSON.stringify(otherItems)).not.toContain(items[0]?.id ?? '');

                                                                          
    const named = await request(server)
      .get(`/v1/usage/events/${items[0]?.id ?? ''}`)
      .set('Authorization', `Bearer ${second.accessToken}`);

    expect(named.status).toBe(404);
  });

  it('E2E-SEC-04 keeps every secret out of the logs and the responses', async () => {
    const capture = captureLogLines();

    try {
      const session = await register('Secret Co', `secret-${Date.now()}@example.com`);
      const metered = await request(server)
        .post('/v1/meter')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .set('Idempotency-Key', `secret-${Date.now()}`)
        .send({});
      expect(metered.status).toBe(201);

      const refused = await request(server)
        .post('/v1/auth/login')
        .send({ email: session.user.email, password: 'not the password' });
      expect(refused.status).toBe(401);

      const logText = capture.lines.join('');
      const responses = JSON.stringify([metered.body, refused.body]);

      console.log('the lines the service wrote', capture.lines.length);

      for (const secret of [PASSWORD, SIGNING_SECRET, session.accessToken]) {
        expect(logText).not.toContain(secret);
        expect(responses).not.toContain(secret);
      }
      expect(logText.toLowerCase()).not.toContain('authorization');
      expect(logText.toLowerCase()).not.toContain('bearer ');
      expect(logText.toLowerCase()).not.toContain('password');

      const events = parseLogLines(
        capture.lines.filter((line) => line.trimStart().startsWith('{')),
      );
      expect(events.length).toBeGreaterThan(0);
      for (const line of events) {
        expect(line['event']).toEqual(expect.any(String));
      }
    } finally {
      capture.restore();
    }
  });

  async function register(
    tenantName: string,
    email: string,
    password: string = PASSWORD,
  ): Promise<SessionBody> {
    const answer = await registerResponse(tenantName, email, password);

    if (answer.status !== 201) {
      throw new Error(`the registration was refused: ${JSON.stringify(answer.body)}`);
    }

    return answer.body as SessionBody;
  }

  async function registerResponse(
    tenantName: string,
    email: string,
    password: string = PASSWORD,
  ): Promise<request.Response> {
    return request(server).post('/v1/auth/register').send({ email, password, tenantName });
  }
});
