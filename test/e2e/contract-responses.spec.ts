import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { reserveFreePort } from '../helpers/app-process';
import { answerFields, compareWithContract } from '../helpers/contract-responses';
import { PaymentDouble } from '../helpers/payment-double';
import { ProviderDouble } from '../helpers/provider-double';
import { signEvent, WEBHOOK_SECRET } from '../helpers/signed-event';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                         
  
                                                                                           
                                                                                             
                                                                                             
                                                                                           
                                                       
  
                                                                                            
                                                                                            
                                                                                           
                                                                                
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const PROVIDER_BASE = 'https://provider.invalid/v1';
const PROVIDER_KEY = 'meterline-test-provider-key-value-0001';
const MODEL = 'MiniMax-M3.1-Flash';
const EFFORT = 'xhigh';
const CEILING = 4000;
const PRICE = 'price_local_plan_pro';

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';
const ADDRESS = 'contract@example.com';
const TENANT_NAME = 'Contract Co';

function addressOf(input: unknown): string {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return (input as { readonly url: string }).url;
}

describe('the answers the contract promises', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let provider: ProviderDouble;
  let payment: PaymentDouble;
  let restoreNetwork: (() => void) | undefined;
  let token: string;
  let tenantId: string;

     
                                                            
    
                                                                                             
                                                                                            
     
  function installDoubles(): () => void {
    const original = globalThis.fetch;
    const scope = globalThis as unknown as { fetch: typeof globalThis.fetch };

    scope.fetch = (input, init) => {
      const address = addressOf(input);
      return address.includes('/v1/checkout/sessions') || address.includes('/v1/subscriptions')
        ? payment.handle(input, init)
        : provider.handle(input, init);
    };

    return () => {
      scope.fetch = original;
    };
  }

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
        STRIPE_PLAN_PRICE_ID_PRO: PRICE,
        PUBLIC_BASE_URL: 'http://localhost:3200',
        PORT: String(port),
        NODE_ENV: 'test',
        DATABASE_URL: database.url,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: MIGRATIONS,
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
    payment = new PaymentDouble();
    restoreNetwork = installDoubles();

    const registered = await request(server)
      .post('/v1/auth/register')
      .send({ email: ADDRESS, password: PASSWORD, tenantName: TENANT_NAME });

    token = String((registered.body as { accessToken: string }).accessToken);
    tenantId = String((registered.body as { tenant: { id: string } }).tenant.id);
  }, 600_000);

  afterAll(async () => {
    restoreNetwork?.();
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  async function deliver(body: string): Promise<request.Response> {
    const timestamp = Math.floor(Date.now() / 1000);
    return request(server)
      .post('/v1/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signEvent(WEBHOOK_SECRET, timestamp, body))
      .send(body);
  }

  it('E2E-REL-59 answers every route the contract states an answer for', async () => {
    const answers: { route: string; fields: readonly string[] }[] = [];

    const record = (route: string, response: request.Response): void => {
      expect(response.status).toBeLessThan(300);
      answers.push({ route, fields: answerFields(response.body) });
    };

    const registered = await request(server)
      .post('/v1/auth/register')
      .send({ email: 'second@example.com', password: PASSWORD, tenantName: 'Second Co' });
    record('POST /v1/auth/register', registered);

    const principal = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    record('GET /v1/auth/me', principal);

                                                                               
    for (const key of ['contract-meter-0001', 'contract-meter-0002']) {
      const metered = await request(server)
        .post('/v1/meter')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', key)
        .send({});
      expect(metered.status).toBe(201);
    }

    const metered = await request(server)
      .post('/v1/meter')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'contract-meter-0003')
      .send({});
    record('POST /v1/meter', metered);

    const generated = await request(server)
      .post('/v1/generate')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'contract-generate-0001')
      .send({ prompt: 'Say one word.' });
    record('POST /v1/generate', generated);

    const checkout = await request(server)
      .post('/v1/billing/checkout')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'contract-checkout-0001')
      .send({ planCode: 'pro' });
    record('POST /v1/billing/checkout', checkout);

    const catalogue = await request(server).get('/v1/plans');
    record('GET /v1/plans', catalogue);

    const events = await request(server)
      .get('/v1/usage/events?limit=1')
      .set('Authorization', `Bearer ${token}`);
    record('GET /v1/usage/events', events);

    const report = await request(server).get('/v1/usage').set('Authorization', `Bearer ${token}`);
    record('GET /v1/usage', report);

                                                                                              
                                                            
    const statement = await request(server)
      .get('/v1/statements')
      .set('Authorization', `Bearer ${token}`);
    record('GET /v1/statements', statement);

                                                                                            
    const delivered = await deliver(
      JSON.stringify({
        id: 'evt_contract_0001',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_contract_0001',
            customer: 'cus_contract_0001',
            subscription: 'sub_contract_0001',
            line_items: [{ price: PRICE, quantity: 1 }],
            metadata: { tenantId, planCode: 'pro' },
          },
        },
      }),
    );
    expect(delivered.status).toBe(200);

    const subscription = await request(server)
      .get('/v1/billing/subscription')
      .set('Authorization', `Bearer ${token}`);
    record('GET /v1/billing/subscription', subscription);

    const mismatches = compareWithContract(answers);

    console.log(
      'the routes compared',
      answers.map((answer) => answer.route),
    );
    console.log('the mismatches', mismatches);

    expect(mismatches).toEqual([]);
  }, 300_000);
});
