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
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PASSWORD = 'correct horse battery staple';

const CALL_PRICE = 2_000_000;
const OVERAGE_PRICE = 5_000_000;

interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

interface ReportBody {
  readonly dimensions: {
    readonly apiCall: { readonly used: number; readonly limit: number; readonly costNano: number };
  };
  readonly totals: {
    readonly costNano: number;
    readonly overageNano: number;
  };
  readonly projection: {
    readonly projectedNano: number | null;
    readonly basis: string;
  };
}

interface EventBody {
  readonly id: string;
  readonly costNano: number;
}

describe('the overage view', () => {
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

    session = (await register('Overage Co', 'overage@example.com')).body as SessionBody;

    await application.query(
      `INSERT INTO plans (
         code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano,
         api_call_price_nano, input_token_price_nano, cached_input_token_price_nano,
         output_token_price_nano, pricing_version, overage_price_nano, is_active
       )
       VALUES ('metered', 'Metered', 2, 100000, 500000000, $1, 300, 30, 1500, 'v1', $2, true)`,
      [CALL_PRICE, OVERAGE_PRICE],
    );
    await application.query("UPDATE subscriptions SET plan_code = 'metered' WHERE tenant_id = $1", [
      session.tenant.id,
    ]);
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('E2E-RPT-07 states the additional charges and the projected cost', async () => {
    for (const key of ['overage-1', 'overage-2', 'overage-3']) {
      const metered = await request(server)
        .post('/v1/meter')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .set('Idempotency-Key', key)
        .send({});
      expect(metered.status).toBe(201);
    }

    const answer = await request(server)
      .get('/v1/usage')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const body = answer.body as ReportBody;

    console.log('the report of a period with an overage', JSON.stringify(body));

    expect(answer.status).toBe(200);
    expect(body.dimensions.apiCall.used).toBe(3);
    expect(body.dimensions.apiCall.limit).toBe(2);
    expect(body.totals.costNano).toBe(2 * CALL_PRICE + OVERAGE_PRICE);
    expect(body.totals.overageNano).toBe(OVERAGE_PRICE);
                                                                                        
    expect(body.projection.basis).toBe('insufficient-elapsed');
    expect(body.projection.projectedNano).toBeNull();

                                                                                            
                        
    const events = await request(server)
      .get('/v1/usage/events?limit=100')
      .set('Authorization', `Bearer ${session.accessToken}`);
    const items = (events.body as { readonly items: readonly EventBody[] }).items;

    console.log('the committed usage', JSON.stringify(items));

    expect(items).toHaveLength(3);
                                                                                
    expect(items.map((item) => item.costNano)).toEqual([OVERAGE_PRICE, CALL_PRICE, CALL_PRICE]);
    expect(items.map((item) => item.costNano)).not.toContain(body.projection.projectedNano);
  });

  async function register(tenantName: string, email: string): Promise<request.Response> {
    return request(server)
      .post('/v1/auth/register')
      .send({ email, password: PASSWORD, tenantName });
  }
});
