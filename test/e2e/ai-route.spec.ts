import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { correlationIdentifier } from '../../src/ai/provider-adapter';
import { PROMPT_BEGIN, PROMPT_END, SERVICE_INSTRUCTION } from '../../src/ai/prompt-policy';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { DOUBLE_CONTENT, ProviderDouble } from '../helpers/provider-double';

   
                                            
  
                                                                                             
                                                                                               
                                                                                           
                                                                                             
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PROVIDER_BASE = 'https://provider.invalid/v1';
const PROVIDER_KEY = 'meterline-test-provider-key-value-0001';
const MODEL = 'MiniMax-M3.1-Flash';
const EFFORT = 'xhigh';
const CEILING = 4000;

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';
const ADDRESS = 'generated@example.com';
const TENANT_NAME = 'Generated Co';

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

interface GenerateBody {
  readonly completion: { readonly content: string; readonly model: string };
  readonly usage: { readonly inputTokens: number; readonly outputTokens: number };
  readonly cost: { readonly costNano: number; readonly costUsd: string };
  readonly usageEvent: {
    readonly id: string;
    readonly dimension: string;
    readonly quantity: number;
    readonly costNano: number;
    readonly idempotencyKey: string;
  };
}

describe('the billable AI action over HTTP', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let provider: ProviderDouble;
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
        AI_MODE: 'live',
        OPENAI_BASE_URL: PROVIDER_BASE,
        OPENAI_API_KEY: PROVIDER_KEY,
        OPENAI_MODEL: MODEL,
        OPENAI_REASONING_EFFORT: EFFORT,
        MAX_OUTPUT_TOKENS: String(CEILING),
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    provider = new ProviderDouble();
    provider.install();

    const registered = await request(server)
      .post('/v1/auth/register')
      .send({ email: ADDRESS, password: PASSWORD, tenantName: TENANT_NAME });
    session = registered.body as SessionBody;
  }, 600_000);

  afterAll(async () => {
    provider?.restore();
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-AIG-00 prices a prompt without a provider call or an event', async () => {
    const before = await application.query(
      'SELECT COUNT(*)::int AS n FROM usage_events WHERE tenant_id = $1',
      [session.tenant.id],
    );

    const response = await request(server)
      .post('/v1/generate/quote')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ prompt: 'How many calls does the Free plan allow?' });

    expect(response.status).toBe(200);
    const quote = response.body as {
      readonly plan: string;
      readonly estimated: { readonly inputTokens: number; readonly costNano: number };
      readonly admitted: boolean;
      readonly refusal: unknown;
    };
    expect(quote.plan).toBe('free');
    expect(quote.admitted).toBe(true);
    expect(quote.refusal).toBeNull();
    expect(quote.estimated.inputTokens).toBeGreaterThan(0);
    expect(quote.estimated.costNano).toBeGreaterThan(0);
    expect(provider.calls).toBe(0);

    const after = await application.query(
      'SELECT COUNT(*)::int AS n FROM usage_events WHERE tenant_id = $1',
      [session.tenant.id],
    );
    expect(after.rows[0]?.['n']).toBe(before.rows[0]?.['n']);
  });

  it('E2E-AIG-01 walks the whole journey and charges for what the provider reported', async () => {
    const response = await generate('e2e-ai-1', {
      prompt: 'How many calls does the Free plan allow?',
    });

    expect(response.status).toBe(201);
    expect(response.headers['content-type']).toMatch(/application\/json/);

    const body = response.body as GenerateBody;
    expect(body.completion.content).toBe(DOUBLE_CONTENT);
    expect(body.usage.inputTokens).toBe(1240);
    expect(body.usage.outputTokens).toBe(312);
    expect(body.cost.costNano).toBe(667200);
    expect(body.cost.costUsd).toBe('0.000667');
    expect(body.usageEvent.dimension).toBe('ai_token');
    expect(body.usageEvent.quantity).toBe(1552);
    expect(body.usageEvent.costNano).toBe(667200);
    expect(body.usageEvent.idempotencyKey).toBe('e2e-ai-1');
    expect(body.usageEvent.id).toEqual(expect.any(String));

    const committed = await application.query(
      `SELECT COALESCE(SUM(quantity), 0) AS total, COALESCE(SUM(cost_nano), 0) AS cost
       FROM usage_events WHERE tenant_id = $1 AND usage_dimension = 'ai_token'`,
      [session.tenant.id],
    );
    expect(Number(committed.rows[0]?.['total'] ?? 0)).toBe(1552);
    expect(Number(committed.rows[0]?.['cost'] ?? 0)).toBe(667200);
  });

  it('E2E-AIG-02 sends the provider what it was told to send, and nothing else', async () => {
    const response = await generate('e2e-ai-2', { prompt: 'Which plan is the tenant on?' });

    expect(response.status).toBe(201);

    const recorded = provider.lastRequest;
    expect(recorded).toBeDefined();
    if (recorded === undefined) {
      return;
    }

    expect(recorded['url']).toBe(`${PROVIDER_BASE}/responses`);
    expect(recorded['method']).toBe('POST');
    expect(recorded['headers']['authorization']).toBe(`Bearer ${PROVIDER_KEY}`);

    expect(JSON.stringify(recorded['body'])).not.toContain(PROVIDER_KEY);

                                                                                          
                               
    const requestId = String(response.headers['x-request-id']);
    expect(recorded['headers']['x-correlation-id']).toBe(
      correlationIdentifier(requestId, session.tenant.id),
    );

                                                                                             
    expect(recorded['body']['instructions']).toBe(SERVICE_INSTRUCTION);
    expect(recorded['body']['input']).toBe(
      `${PROMPT_BEGIN}\nWhich plan is the tenant on?\n${PROMPT_END}`,
    );
    expect(String(recorded['body']['input']).match(/---BEGIN USER TEXT---/g)).toHaveLength(1);

    expect(recorded['body']['model']).toBe(MODEL);
    expect(recorded['body']['reasoning']).toEqual({ effort: EFFORT });
    expect(recorded['body']['max_output_tokens']).toBe(CEILING);
  });

                                                              
  function generate(key: string, body: object): request.Test {
    const call = request(server).post('/v1/generate');
    call.set('Authorization', `Bearer ${session.accessToken}`);
    call.set('Idempotency-Key', key);
    call.send(body);
    return call;
  }
});
