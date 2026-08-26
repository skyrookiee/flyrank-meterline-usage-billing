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
import {
  DOUBLE_CONTENT,
  DOUBLE_MODEL,
  DOUBLE_REQUEST_ID,
  ProviderDouble,
} from '../helpers/provider-double';
import { responsesPayload } from '../helpers/provider-double';

   
                                                         
  
                                                                                             
                                                                                          
                                                                                              
                                             
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PROVIDER_BASE = 'https://provider.invalid/v1';
const PROVIDER_KEY = 'meterline-test-provider-key-value-0001';
const MODEL = 'MiniMax-M3.1-Flash';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');
const PASSWORD = 'correct horse battery staple';

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

interface GenerateBody {
  readonly completion: {
    readonly content: string;
    readonly reasoningContent: string | null;
    readonly finishReason: string;
    readonly model: string;
    readonly providerRequestId: string | null;
  };
  readonly usage: {
    readonly inputTokens: number;
    readonly cachedInputTokens: number;
    readonly outputTokens: number;
    readonly reasoningTokens?: number;
    readonly reasoningReported: boolean;
  };
  readonly cost: {
    readonly costNano: number;
    readonly costUsd: string;
    readonly breakdown: Record<string, number>;
  };
  readonly usageEvent: {
    readonly id: string;
    readonly dimension: string;
    readonly quantity: number;
    readonly costNano: number;
    readonly periodStart: string;
    readonly periodEnd: string;
    readonly idempotencyKey: string;
    readonly createdAt: string;
  };
}

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
  };
}

describe('the billable AI action', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let provider: ProviderDouble;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 8,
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
        STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
        STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
        PUBLIC_BASE_URL: 'http://localhost:3200',
        PORT: String(port),
        NODE_ENV: 'test',
        DATABASE_URL: database.url,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: MIGRATIONS,
        OPENAI_BASE_URL: PROVIDER_BASE,
        OPENAI_API_KEY: PROVIDER_KEY,
        OPENAI_MODEL: MODEL,
        OPENAI_REASONING_EFFORT: 'xhigh',
        MAX_OUTPUT_TOKENS: '4000',
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;

    provider = new ProviderDouble();
    provider.install();
  }, 600_000);

  afterAll(async () => {
    provider?.restore();
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-AIG-02 records the provider\u2019s own report on the event', async () => {
    const session = await register('AI Ledger Co', 'ai-ledger@example.com');

    const response = await generate(session.accessToken, 'ai-key-1', {
      prompt: 'How many calls does the Free plan allow?',
    });

    expect(response.status).toBe(201);
    const body = response.body as GenerateBody;

    expect(body.completion.content).toBe(DOUBLE_CONTENT);
    expect(body.completion.finishReason).toBe('stop');
    expect(body.completion.model).toBe(DOUBLE_MODEL);
    expect(body.completion.providerRequestId).toBe(DOUBLE_REQUEST_ID);
    expect(body.usage).toEqual({
      inputTokens: 1240,
      cachedInputTokens: 640,
      outputTokens: 312,
      reasoningTokens: 118,
      reasoningReported: true,
    });
    expect(body.cost.costNano).toBe(667200);
    expect(body.cost.costUsd).toBe('0.000667');
    expect(body.cost.breakdown).toEqual({
      freshInputTokens: 600,
      freshInputNano: 180000,
      cachedInputTokens: 640,
      cachedInputNano: 19200,
      outputTokens: 312,
      outputNano: 468000,
      overageTokens: 0,
      overageNano: 0,
    });
    expect(body.usageEvent.dimension).toBe('ai_token');
    expect(body.usageEvent.quantity).toBe(1552);

    const rows = await eventsOf(session.tenant.id);
    expect(rows).toHaveLength(1);
    const row = rows[0];
    if (row === undefined) {
      return;
    }

    expect(row['usage_dimension']).toBe('ai_token');
    expect(row['usage_type']).toBe('ai_token');
    expect(Number(row['quantity'])).toBe(1552);
    expect(Number(row['cost_nano'])).toBe(667200);
    expect(row['usage_detail']).toEqual({
      inputTokens: 1240,
      cachedInputTokens: 640,
      outputTokens: 312,
      reasoningTokens: 118,
      reasoningReported: true,
    });
    expect(row['provider']).toBe('provider.invalid');
    expect(row['provider_request_id']).toBe(DOUBLE_REQUEST_ID);
    expect(row['pricing_version']).toBe('v1');
    expect(row['idempotency_key']).toBe('ai-key-1');
    expect(row['id']).toBe(body.usageEvent.id);

    const periodStart = row['period_start'];
    const periodEnd = row['period_end'];
    expect(periodStart).toBeInstanceOf(Date);
    expect(periodEnd).toBeInstanceOf(Date);
    if (!(periodStart instanceof Date) || !(periodEnd instanceof Date)) {
      return;
    }
    expect(periodStart.toISOString()).toBe(body.usageEvent.periodStart);
    expect(periodEnd.toISOString()).toBe(body.usageEvent.periodEnd);

                                                                             
    provider.answerWith(
      responsesPayload({
        usage: {
          input_tokens: 10,
          output_tokens: 312,
          total_tokens: 322,
          input_tokens_details: { cached_tokens: 20 },
          output_tokens_details: { reasoning_tokens: 118 },
        },
      }),
    );
    const refused = await generate(session.accessToken, 'ai-key-2', {
      prompt: 'An unusable report.',
    });

    expect(refused.status).toBe(502);
    expect((refused.body as FailureBody).error.code).toBe('PROVIDER_ERROR');
    expect(await countEventsOf(session.tenant.id)).toBe(1);

    provider.answerWith(responsesPayload());
  });

  it('IT-AIG-03 keeps the key usable after a failure and spends it once after a success', async () => {
    const session = await register('AI Key Co', 'ai-key@example.com');

    provider.failWith({ kind: 'timeout' });
    const failed = await generate(session.accessToken, 'ai-key-3', {
      prompt: 'The first attempt.',
    });

    expect(failed.status).toBe(504);
    expect((failed.body as FailureBody).error.code).toBe('PROVIDER_TIMEOUT');
    expect(await countEventsOf(session.tenant.id)).toBe(0);
    expect(await committedTokens(session.tenant.id)).toBe(0);

    provider.failWith(null);
    const retried = await generate(session.accessToken, 'ai-key-3', {
      prompt: 'The first attempt.',
    });

    expect(retried.status).toBe(201);
    expect(await countEventsOf(session.tenant.id)).toBe(1);
    expect(await committedTokens(session.tenant.id)).toBe(1552);

    const replay = await generate(session.accessToken, 'ai-key-3', {
      prompt: 'The first attempt.',
    });

    expect(replay.status).toBe(201);
    expect(replay.text).toBe(retried.text);
    expect(await countEventsOf(session.tenant.id)).toBe(1);
    expect(await committedTokens(session.tenant.id)).toBe(1552);

    const conflict = await generate(session.accessToken, 'ai-key-3', {
      prompt: 'A different question.',
    });

    expect(conflict.status).toBe(409);
    expect((conflict.body as FailureBody).error.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
    expect(await countEventsOf(session.tenant.id)).toBe(1);
    expect(await committedTokens(session.tenant.id)).toBe(1552);
  });

                                                                      
  async function register(tenantName: string, email: string): Promise<SessionBody> {
    const response = await request(server)
      .post('/v1/auth/register')
      .send({ email, password: PASSWORD, tenantName });
    expect(response.status).toBe(201);
    return response.body as SessionBody;
  }

  function generate(accessToken: string, key: string, body: object): request.Test {
    const call = request(server).post('/v1/generate');
    call.set('Authorization', `Bearer ${accessToken}`);
    call.set('Idempotency-Key', key);
    call.send(body);
    return call;
  }

                                          
  async function eventsOf(tenantId: string): Promise<readonly Record<string, unknown>[]> {
    const answer = await application.query('SELECT * FROM usage_events WHERE tenant_id = $1', [
      tenantId,
    ]);
    return answer.rows;
  }

                                          
  async function countEventsOf(tenantId: string): Promise<number> {
    const answer = await application.query(
      'SELECT COUNT(*) AS count FROM usage_events WHERE tenant_id = $1',
      [tenantId],
    );
    return Number(answer.rows[0]?.['count'] ?? 0);
  }

                                                              
  async function committedTokens(tenantId: string): Promise<number> {
    const answer = await application.query(
      `SELECT COALESCE(SUM(quantity), 0) AS total FROM usage_events
       WHERE tenant_id = $1 AND usage_dimension = 'ai_token'`,
      [tenantId],
    );
    return Number(answer.rows[0]?.['total'] ?? 0);
  }
});
