import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { AiConcurrency } from '../../src/ai/concurrency';
import { ProviderAdapter } from '../../src/ai/provider-adapter';
import type { ProviderUsageSection } from '../../src/ai/provider-adapter';
import type { CompletionRequest, ProviderOutcome } from '../../src/ai/provider-port';
import { reportedInputTokens } from '../../src/ai/usage-report';
import type { CanonicalUsageReport } from '../../src/ai/usage-report';
import { normaliseUsage } from '../../src/ai/usage-normaliser';
import { SERVICE_CONFIGURATION } from '../../src/config/configuration';
import { costAiTokens } from '../../src/costing/cost-engine';
import type { AiTokenDetail } from '../../src/costing/cost-engine';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ServiceError } from '../../src/errors/service-error';
import { MeteringCommand } from '../../src/metering/metering-command';
import type { MeteringRequest } from '../../src/metering/metering-command';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                      
  
                                                                                       
                                                                                                 
                                                                                                 
                                   
  
                                                                                                 
                                                                                                  
                                   
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const LIMIT = 2;

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

const RESPONSES_PAYLOAD = {
  id: 'resp-9f2c',
  model: 'MiniMax-M3.1-Flash',
  status: 'completed',
  output: [
    {
      type: 'message',
      content: [{ type: 'output_text', text: 'The Free plan allows one thousand calls.' }],
    },
  ],
  usage: {
    input_tokens: 1240,
    output_tokens: 312,
    total_tokens: 1552,
    input_tokens_details: { cached_tokens: 640 },
    output_tokens_details: { reasoning_tokens: 118 },
  },
};

describe('the per-tenant concurrency cap', () => {
  let service: RunningService;
  let database: TestDatabase;
  let application: DatabaseClient;
  let command: MeteringCommand;
  let cap: AiConcurrency;
  let adapter: ProviderAdapter;
  let provider: HeldProvider;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 8,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

    provider = new HeldProvider();
    const providerUrl = await provider.start();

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
        OPENAI_BASE_URL: providerUrl,
        OPENAI_API_KEY: 'meterline-test-provider-key-value-0001',
        OPENAI_MODEL: 'MiniMax-M3.1-Flash',
        OPENAI_REASONING_EFFORT: 'xhigh',
        AI_TRANSPORT: 'responses',
        AI_MAX_CONCURRENCY_PER_TENANT: String(LIMIT),
      },
      exit: jest.fn(),
    });

    cap = service.app.get(AiConcurrency);
    adapter = new ProviderAdapter(service.app.get(SERVICE_CONFIGURATION), normalise);
    command = service.app.get(MeteringCommand);
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    await provider?.stop().catch(() => undefined);
    database?.stop();
  });

  it('IT-AIG-01 admits the configured number of requests and refuses the next', async () => {
    const owner = await createTenant('Cap Co', 'cap-co');
    provider.hold();
    const before = provider.calls;

    const first = cap.run(owner, () => providerCall(owner));
    const second = cap.run(owner, () => providerCall(owner));
    await provider.waitForCalls(before + LIMIT);

    expect(cap.inFlight(owner)).toBe(LIMIT);

    const failure = await failureOf(() => cap.run(owner, () => providerCall(owner)));

    expect(failure).toBeInstanceOf(ServiceError);
    const refusal = failure as ServiceError;
    expect(refusal.code).toBe('AI_CONCURRENCY_LIMIT');
    expect(refusal.message).toBe(
      'The tenant already holds the maximum number of AI requests in flight.',
    );
    expect(refusal.details).toEqual({ cause: 'concurrency-limit', limit: LIMIT, used: LIMIT });
    expect(refusal.headers).toBeUndefined();
    expect(provider.calls).toBe(before + LIMIT);

    provider.release();
    await Promise.all([first, second]);

    expect(cap.inFlight(owner)).toBe(0);

    const admitted = await cap.run(owner, () => providerCall(owner));

    expect(admitted.ok).toBe(true);
    expect(provider.calls).toBe(before + LIMIT + 1);
  }, 120_000);

  it('bills nothing for the refused request and leaves the key usable', async () => {
    const owner = await createTenant('Cap Co Two', 'cap-co-two');
    provider.hold();
    const before = provider.calls;

    const first = cap.run(owner, () => providerCall(owner));
    const second = cap.run(owner, () => providerCall(owner));
    await provider.waitForCalls(before + LIMIT);

    const failure = await failureOf(() =>
      command.execute(aiRequest(owner, 'cap-key', 'fingerprint-cap')),
    );

    expect(failure).toBeInstanceOf(ServiceError);
    expect((failure as ServiceError).code).toBe('AI_CONCURRENCY_LIMIT');
    expect(await eventsOf(owner)).toHaveLength(0);
    expect(provider.calls).toBe(before + LIMIT);

    provider.release();
    await Promise.all([first, second]);

    const answer = await command.execute(aiRequest(owner, 'cap-key', 'fingerprint-cap'));

    expect(answer.status).toBe(201);
    expect(await eventsOf(owner)).toHaveLength(1);
  }, 120_000);

  it('leaves another tenant alone', async () => {
    const owner = await createTenant('Cap Co Three', 'cap-co-three');
    const other = await createTenant('Cap Co Four', 'cap-co-four');
    provider.hold();
    const before = provider.calls;

    const first = cap.run(owner, () => providerCall(owner));
    const second = cap.run(owner, () => providerCall(owner));
    await provider.waitForCalls(before + LIMIT);

    const refused = await failureOf(() => cap.run(owner, () => providerCall(owner)));
    expect(refused).toBeInstanceOf(ServiceError);

    const otherCall = cap.run(other, () => providerCall(other));
    await provider.waitForCalls(before + LIMIT + 1);

    expect(cap.inFlight(other)).toBe(1);

    provider.release();
    await Promise.all([first, second, otherCall]);
  }, 120_000);

  it('never takes a slot for a request refused for another reason', async () => {
    const owner = await createTenant('Cap Co Five', 'cap-co-five');
    await insertTokens(owner, 'at-allowance', 100000);
    const before = provider.calls;

    const failure = await failureOf(() =>
      command.execute(aiRequest(owner, 'over-key', 'fingerprint-over')),
    );

    expect(failure).toBeInstanceOf(ServiceError);
    expect((failure as ServiceError).code).toBe('PLAN_LIMIT_EXCEEDED');
    expect(cap.inFlight(owner)).toBe(0);
    expect(provider.calls).toBe(before);
    expect(await eventsOf(owner)).toHaveLength(1);
  }, 120_000);

  function providerCall(owner: string): Promise<ProviderOutcome> {
    const request: CompletionRequest = {
      tenantId: owner,
      requestId: '06GQVNG5R825E4WYTC84RFS3QM',
      messages: [
        { role: 'system', content: 'You are Meterline. Answer the question and nothing else.' },
        { role: 'user', content: 'How many calls does the Free plan allow?' },
      ],
      maxOutputTokens: 4000,
      reasoningEffort: 'xhigh',
      timeoutMs: 30_000,
    };
    return adapter.complete(request);
  }

     
                                                                           
    
                                                                                            
                                                                      
     
  function aiRequest(owner: string, key: string, fingerprint: string): MeteringRequest {
    return {
      tenantId: owner,
      idempotencyKey: key,
      requestFingerprint: fingerprint,
      billable: { kind: 'ai_token', estimatedInputTokens: 1240, reservedCostNano: 667200 },
      work: async () => {
        const outcome = await cap.run(owner, () => providerCall(owner));
        if (!outcome.ok) {
          throw new ServiceError('PROVIDER_ERROR', 'the provider failed');
        }
        const report = outcome.response.usage;
        if (report === null) {
          throw new ServiceError('PROVIDER_ERROR', 'the provider reported no usage');
        }
        const inputTokens = reportedInputTokens(report);
        return {
          quantity: inputTokens + report.outputTokens,
          detail: {
            inputTokens,
            cachedInputTokens: report.cachedInputTokens,
            outputTokens: report.outputTokens,
            reasoningTokens: report.reasoningTokens ?? 0,
          },
          provider: 'api.minimax.io',
          providerRequestId: outcome.response.providerRequestId,
        };
      },
      price: (prices, outcome) => costAiTokens(tokenDetailOf(outcome.detail), prices),
      answer: (parts) => ({
        usageEvent: parts.usageEvent,
        usage: { apiCall: parts.usage.apiCall, aiToken: parts.usage.aiToken },
      }),
    };
  }

  function tokenDetailOf(detail: Record<string, unknown> | null): AiTokenDetail {
    return {
      inputTokens: Number(detail?.['inputTokens'] ?? 0),
      cachedInputTokens: Number(detail?.['cachedInputTokens'] ?? 0),
      outputTokens: Number(detail?.['outputTokens'] ?? 0),
      reasoningTokens: Number(detail?.['reasoningTokens'] ?? 0),
    };
  }

  async function createTenant(name: string, slug: string): Promise<string> {
    const tenant = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, slug],
    );
    const id = String(tenant.rows[0]?.['id']);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', $2, $3)`,
      [id, PERIOD_START, PERIOD_END],
    );
    return id;
  }

                                          
  async function eventsOf(owner: string): Promise<readonly unknown[]> {
    const answer = await application.query(
      'SELECT id FROM usage_events WHERE tenant_id = $1 ORDER BY created_at, id',
      [owner],
    );
    return answer.rows;
  }

  async function insertTokens(owner: string, key: string, quantity: number): Promise<void> {
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version
       )
       VALUES ($1, $2, $3, 'ai_token', 'ai_token', $4, 30000000, $5, $6, null,
               '"{}"'::jsonb, 'internal', 'v1')`,
      [owner, key, `fingerprint-${key}`, quantity, PERIOD_START, PERIOD_END],
    );
  }
});

function normalise(section: ProviderUsageSection | null): CanonicalUsageReport | null {
  const result = normaliseUsage(section, 'responses');
  return result.accepted ? result.report : null;
}

                                                                         
async function failureOf(work: () => Promise<unknown>): Promise<unknown> {
  try {
    await work();
    return undefined;
  } catch (error) {
    return error;
  }
}

                                                          
class HeldProvider {
  readonly #server: Server;
  readonly #held: Array<() => void> = [];
  #waiters: Array<{ readonly count: number; readonly resolve: () => void }> = [];
  #calls = 0;
  #holding = false;

  constructor() {
    this.#server = createServer((incoming, outgoing) => {
      incoming.resume();
      incoming.on('end', () => {
        this.#calls += 1;
        this.#notify();
        const answer = (): void => {
          outgoing.writeHead(200, { 'Content-Type': 'application/json' });
          outgoing.end(JSON.stringify(RESPONSES_PAYLOAD));
        };
        if (this.#holding) {
          this.#held.push(answer);
          return;
        }
        answer();
      });
    });
  }

                                                          
  get calls(): number {
    return this.#calls;
  }

                                                                         
  hold(): void {
    this.#holding = true;
  }

  release(): void {
    this.#holding = false;
    const held = this.#held.splice(0);
    for (const answer of held) {
      answer();
    }
  }

                                                                  
  async waitForCalls(count: number): Promise<void> {
    if (this.#calls >= count) {
      return;
    }
    await new Promise<void>((resolve) => {
      this.#waiters.push({ count, resolve });
    });
  }

  async start(): Promise<string> {
    await new Promise<void>((resolve) => this.#server.listen(0, '127.0.0.1', resolve));
    const address = this.#server.address() as AddressInfo;
    return `http://127.0.0.1:${address.port}`;
  }

  async stop(): Promise<void> {
    this.release();
    await new Promise<void>((resolve) => {
      this.#server.closeAllConnections();
      this.#server.close(() => resolve());
    });
  }

                                                                   
  #notify(): void {
    const waiting = this.#waiters.filter((waiter) => this.#calls >= waiter.count);
    this.#waiters = this.#waiters.filter((waiter) => this.#calls < waiter.count);
    for (const waiter of waiting) {
      waiter.resolve();
    }
  }
}
