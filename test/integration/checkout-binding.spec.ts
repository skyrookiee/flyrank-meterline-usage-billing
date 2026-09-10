import { join } from 'node:path';
import { validateConfiguration } from '../../src/config/validate';
import type { ServiceConfiguration } from '../../src/config/configuration';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import { CheckoutStore } from '../../src/payments/checkout-store';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { CheckoutAction } from '../../src/payments/checkout-action';
import { PaymentAdapter } from '../../src/payments/payment-adapter';
import { ProviderCustomerBinder } from '../../src/payments/provider-customer';
import { PaymentDouble } from '../helpers/payment-double';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                
  
                                                                                               
                                                                                              
                                
   

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

describe("the checkout's tenant binding", () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let action: CheckoutAction;
  let provider: PaymentDouble;
  let first: string;
  let second: string;
  let third: string;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

    const configuration = configurationOf();
    const reads = new ReadLayer(application);
    action = new CheckoutAction(
      new PlanCatalogue(reads),
      new PaymentAdapter(configuration),
      configuration,
      new ProviderCustomerBinder(application, reads),
      new CheckoutStore(application, reads),
    );

    first = await tenant('first');
    second = await tenant('second');
    third = await tenantWithoutSubscription('third');
  }, 600_000);

  afterAll(async () => {
    provider?.restore();
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  beforeEach(() => {
    provider = new PaymentDouble();
    provider.install();
  });

  afterEach(() => {
    provider.restore();
  });

  it("writes the provider's identifier on the tenant that asked, and on no other", async () => {
    await action.checkout(first, { planCode: 'pro' }, 'binding-key-0001');

    expect(await customerIdOf(first)).toBe('cus_meterline_double_0001');
    expect(await customerIdOf(second)).toBeNull();
  });

  it('changes no other column of the row and creates no row of its own', async () => {
    const before = await subscriptionRow(first);

    await action.checkout(first, { planCode: 'pro' }, 'binding-key-0001');

    const after = await subscriptionRow(first);
    expect(after.plan_code).toBe(before.plan_code);
    expect(after.status).toBe(before.status);
    expect(after.current_period_start).toEqual(before.current_period_start);
    expect(after.current_period_end).toEqual(before.current_period_end);
    expect(after.cancel_at_period_end).toBe(before.cancel_at_period_end);
    expect(after.provider_subscription_id).toBe(before.provider_subscription_id);

    const events = await application.query('SELECT count(*) AS count FROM usage_events');
    expect(Number(events.rows[0]?.['count'])).toBe(0);
  });

  it('leaves the row byte-identical when the checkout fails', async () => {
    const before = await subscriptionRow(first);
    provider.failWith({ kind: 'status', status: 500 });

    await expect(action.checkout(first, { planCode: 'pro' }, 'binding-key-0002')).rejects.toThrow();

    expect(await subscriptionRow(first)).toEqual(before);
  });

  it('reads the subscription with another tenant identifier and finds nothing', async () => {
    const reads = new ReadLayer(application);
    const columns = [{ name: 'id', kind: 'uuid' }] as const;

                                                                                            
                                        
    const without = await reads.list(third, 'subscriptions', [...columns], (values) => values.id);
    expect(without).toEqual([]);

                                                                                       
    const with_ = await reads.list(first, 'subscriptions', [...columns], (values) => values.id);
    expect(with_).toHaveLength(1);
    expect(with_[0]).toBe(await subscriptionIdOf(first));
  });

  async function tenant(slug: string): Promise<string> {
    const id = await tenantWithoutSubscription(slug);

    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', now(), now() + interval '1 month')`,
      [id],
    );
    return id;
  }

                                                
  async function tenantWithoutSubscription(slug: string): Promise<string> {
    const created = await application.query(
      'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
      [`Tenant ${slug}`, slug],
    );
    const id = created.rows[0]?.['id'];
    if (typeof id !== 'string') {
      throw new Error('the tenant was not created.');
    }
    return id;
  }

                                                             
  async function subscriptionIdOf(tenantId: string): Promise<string> {
    const answer = await application.query('SELECT id FROM subscriptions WHERE tenant_id = $1', [
      tenantId,
    ]);
    const id = answer.rows[0]?.['id'];
    if (typeof id !== 'string') {
      throw new Error('the subscription row was not found.');
    }
    return id;
  }

                                                                        
  async function customerIdOf(tenantId: string): Promise<string | null> {
    const answer = await application.query(
      'SELECT provider_customer_id FROM subscriptions WHERE tenant_id = $1',
      [tenantId],
    );
    const value = answer.rows[0]?.['provider_customer_id'];
    return typeof value === 'string' ? value : null;
  }

                                                                  
  async function subscriptionRow(
    tenantId: string,
  ): Promise<Record<string, unknown> & { plan_code: string; status: string }> {
    const answer = await application.query(
      `SELECT plan_code, status, current_period_start, current_period_end, cancel_at_period_end,
              provider_customer_id, provider_subscription_id
         FROM subscriptions WHERE tenant_id = $1`,
      [tenantId],
    );
    const row = answer.rows[0];
    if (row === undefined) {
      throw new Error('the subscription row was not found.');
    }
    return row as Record<string, unknown> & { plan_code: string; status: string };
  }
});

                                                                   
function configurationOf(): ServiceConfiguration {
  const environment: NodeJS.ProcessEnv = {
    JWT_SECRET: 'meterline-test-signing-secret-value-0001',
    DATABASE_URL: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    DATABASE_STATEMENT_TIMEOUT_MS: '15000',
    MIGRATIONS_DIR: MIGRATIONS,
    STRIPE_PROTOCOL: 'http',
    PAYMENT_PROVIDER: 'mock',
    STRIPE_HOST: 'localhost',
    STRIPE_PORT: '9100',
    STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
    STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
    STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
    PUBLIC_BASE_URL: 'http://localhost:3200',
  };

  const result = validateConfiguration(environment);
  if (!result.ok) {
    throw new Error(
      `the configuration was refused: ${result.problems.map((problem) => problem.variable).join(', ')}`,
    );
  }
  return result.config;
}
