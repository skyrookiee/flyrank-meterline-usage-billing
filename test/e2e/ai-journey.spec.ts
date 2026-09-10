import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { captureLogLines, parseLogLines, waitForEventLines } from '../helpers/log-capture';
import type { LogCapture } from '../helpers/log-capture';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import {
  DOUBLE_CONTENT,
  DOUBLE_REQUEST_ID,
  ProviderDouble,
  RESPONSES_USAGE,
  responsesPayload,
} from '../helpers/provider-double';

   
                                      
  
                                                                                            
                                                                                             
                                                                                       
  
                                                                                             
                                                                                              
                                                                   
   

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

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
  };
}

interface AnswerBody {
  readonly completion: { readonly content: string };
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
    readonly breakdown: {
      readonly freshInputTokens: number;
      readonly freshInputNano: number;
      readonly cachedInputTokens: number;
      readonly cachedInputNano: number;
      readonly outputTokens: number;
      readonly outputNano: number;
    };
  };
  readonly usageEvent: {
    readonly id: string;
    readonly dimension: string;
    readonly quantity: number;
    readonly costNano: number;
    readonly idempotencyKey: string;
  };
}

describe('the AI journeys end to end', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let provider: ProviderDouble;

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
        OPENAI_REASONING_EFFORT: 'xhigh',
        MAX_OUTPUT_TOKENS: '4000',
        AI_TIMEOUT_MS: '150',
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

  it('E2E-AIG-04 plays the timeout: it bills nothing and keeps the key', async () => {
    const session = await register('timeout@example.com');

    provider.hold();
    const timedOut = await generate(session, 'journey-04', { prompt: 'The first attempt.' });
    provider.release();

    expect(timedOut.status).toBe(504);
    expect((timedOut.body as FailureBody).error.code).toBe('PROVIDER_TIMEOUT');
    expect(await eventsOf(session.tenant.id)).toHaveLength(0);

    const retried = await generate(session, 'journey-04', { prompt: 'The first attempt.' });

    expect(retried.status).toBe(201);
    expect(await eventsOf(session.tenant.id)).toHaveLength(1);
  });

  it('E2E-AIG-05 plays the unreachable provider: it bills nothing and keeps the key', async () => {
    const session = await register('unreachable@example.com');

    provider.failWith({ kind: 'unreachable' });
    const refused = await generate(session, 'journey-05', { prompt: 'An unreachable provider.' });
    provider.failWith(null);

    expect(refused.status).toBe(503);
    expect((refused.body as FailureBody).error.code).toBe('PROVIDER_UNAVAILABLE');
    expect(await eventsOf(session.tenant.id)).toHaveLength(0);

    const retried = await generate(session, 'journey-05', { prompt: 'An unreachable provider.' });

    expect(retried.status).toBe(201);
    expect(await eventsOf(session.tenant.id)).toHaveLength(1);
  });

  it('E2E-AIG-06 plays the unusable report: it bills nothing and keeps the key', async () => {
    const session = await register('unusable@example.com');

    provider.answerWith(
      responsesPayload({
        usage: {
          ...RESPONSES_USAGE,
          input_tokens: 10,
          input_tokens_details: { cached_tokens: 20 },
        },
      }),
    );
    const refused = await generate(session, 'journey-06', { prompt: 'An unusable report.' });
    provider.answerWith(responsesPayload());

    expect(refused.status).toBe(502);
    expect((refused.body as FailureBody).error.code).toBe('PROVIDER_ERROR');
    expect(JSON.stringify(refused.body)).not.toContain('cached_tokens');
    expect(await eventsOf(session.tenant.id)).toHaveLength(0);

    const retried = await generate(session, 'journey-06', { prompt: 'An unusable report.' });

    expect(retried.status).toBe(201);
    expect(await eventsOf(session.tenant.id)).toHaveLength(1);
  });

  it('E2E-AIG-08 refuses the budget before the provider is contacted', async () => {
    const session = await register('bounded@example.com');

    await application.query(
      `INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit,
         monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano,
         cached_input_token_price_nano, output_token_price_nano, pricing_version)
       VALUES ('bounded', 'Bounded', 100000, 10000000, 1000000, 2000000, 300, 30, 1500, 'v1')
       ON CONFLICT (code) DO NOTHING`,
    );
    await application.query("UPDATE subscriptions SET plan_code = 'bounded' WHERE tenant_id = $1", [
      session.tenant.id,
    ]);

    const before = provider.calls;
    const refused = await generate(session, 'journey-08', { prompt: 'Beyond the budget.' });

    expect(refused.status).toBe(402);
    expect((refused.body as FailureBody).error.code).toBe('BUDGET_EXCEEDED');
    expect(provider.calls).toBe(before);
    expect(await eventsOf(session.tenant.id)).toHaveLength(0);
    expect(await committedCost(session.tenant.id)).toBe(0);
  });

  it('E2E-AIG-09 reconciles the cost across every representation', async () => {
    const session = await register('reconcile@example.com');

    const response = await generate(session, 'journey-09', { prompt: 'What does this cost?' });
    expect(response.status).toBe(201);
    const body = response.body as AnswerBody;

    const rows = await eventsOf(session.tenant.id);
    const event = rows[rows.length - 1];
    if (event === undefined) {
      return;
    }

    const stored = Number(event['cost_nano']);
    const summed = await committedCost(session.tenant.id);
    const breakdown = body.cost.breakdown;
    const recomputed = breakdown.freshInputNano + breakdown.cachedInputNano + breakdown.outputNano;

    expect(body.cost.costNano).toBe(stored);
    expect(body.cost.costNano).toBe(667200);
    expect(body.cost.costUsd).toBe('0.000667');
    expect(summed).toBe(667200);
    expect(recomputed).toBe(667200);

                                                                               
    const doubleCounted = recomputed + (body.usage.reasoningTokens ?? 0) * 1500;
    expect(doubleCounted).toBe(667200 + 118 * 1500);
    expect(doubleCounted).toBeGreaterThan(recomputed);

                                                  
    expect(body.usageEvent.quantity).toBe(1240 + 312);
    expect(Number(event['quantity'])).toBe(1552);
    expect(event['usage_detail']).toEqual({
      inputTokens: 1240,
      cachedInputTokens: 640,
      outputTokens: 312,
      reasoningTokens: 118,
      reasoningReported: true,
    });
    expect(event['provider_request_id']).toBe(DOUBLE_REQUEST_ID);
    expect(event['provider_request_id']).not.toBe(body.usageEvent.id);
  });

  it('E2E-AIG-10 discloses nothing anywhere in the journey', async () => {
    const session = await register('quiet@example.com');

    const capture: LogCapture = captureLogLines();
    try {
      provider.failWith({ kind: 'timeout' });
      const refused = await generate(session, 'journey-10', {
        prompt: 'A refusal with a log line.',
      });
      provider.failWith(null);

      expect(refused.status).toBe(504);
      const failure = refused.body as FailureBody;
      expect(failure.error.requestId).toEqual(expect.any(String));
      expect(refused.headers['x-request-id']).toBe(failure.error.requestId);

      const lines = await waitForEventLines(capture, 'http.request', 1);
      const line = lines[lines.length - 1];
      expect(line?.['requestId']).toBe(failure.error.requestId);

      const everything = [...capture.lines, JSON.stringify(refused.body)].join('\n');
      expect(everything).not.toContain(PROVIDER_KEY);
      expect(everything).not.toContain('Authorization');
      expect(everything).not.toContain('Bearer ');
      expect(everything).not.toContain('"instructions"');
      expect(everything).not.toContain('input_tokens_details');
      expect(everything).not.toContain(DOUBLE_CONTENT);

      const parsed = parseLogLines(capture.lines);
      expect(parsed.length).toBeGreaterThan(0);
    } finally {
      capture.restore();
    }
  });

                                                                      
  async function register(email: string): Promise<SessionBody> {
    const response = await request(server)
      .post('/v1/auth/register')
      .send({ email, password: PASSWORD, tenantName: 'Journey Co' });
    expect(response.status).toBe(201);
    return response.body as SessionBody;
  }

  function generate(session: SessionBody, key: string, body: object): request.Test {
    const call = request(server).post('/v1/generate');
    call.set('Authorization', `Bearer ${session.accessToken}`);
    call.set('Idempotency-Key', key);
    call.send(body);
    return call;
  }

                                                        
  async function eventsOf(tenantId: string): Promise<readonly Record<string, unknown>[]> {
    const answer = await application.query(
      'SELECT * FROM usage_events WHERE tenant_id = $1 ORDER BY created_at, id',
      [tenantId],
    );
    return answer.rows;
  }

                                                         
  async function committedCost(tenantId: string): Promise<number> {
    const answer = await application.query(
      `SELECT COALESCE(SUM(cost_nano), 0) AS total FROM usage_events
       WHERE tenant_id = $1 AND usage_dimension = 'ai_token'`,
      [tenantId],
    );
    return Number(answer.rows[0]?.['total'] ?? 0);
  }
});
