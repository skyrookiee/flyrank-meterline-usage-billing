import { join } from 'node:path';
import { validateConfiguration } from '../../src/config/validate';
import type { ServiceConfiguration } from '../../src/config/configuration';
import { CheckoutStore } from '../../src/payments/checkout-store';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import { DatabaseClient } from '../../src/database/database-client';
import { ReadLayer } from '../../src/database/read-layer';
import { ServiceError } from '../../src/errors/service-error';
import { CheckoutAction } from '../../src/payments/checkout-action';
import { PaymentAdapter } from '../../src/payments/payment-adapter';
import { ProviderCustomerBinder } from '../../src/payments/provider-customer';
import { PaymentDouble } from '../helpers/payment-double';

   
                                          
  
                                                                                             
                                                                                              
                                                                                                
                            
   

const projectRoot = join(__dirname, '..', '..');

const TENANT = '2b0d5a41-9d1f-4a1e-9d3a-0f1e2d3c4b5a';

const PRICE_ID = 'price_local_plan_pro';

const PLAN_ROWS: readonly Record<string, unknown>[] = [
  {
    code: 'free',
    name: 'Free',
    monthly_api_call_limit: 1000,
    monthly_ai_token_limit: 100000,
    monthly_cost_budget_nano: 500000000,
    api_call_price_nano: 2000000,
    input_token_price_nano: 300,
    cached_input_token_price_nano: 30,
    output_token_price_nano: 1500,
    pricing_version: 'v1',
    overage_price_nano: null,
    is_active: true,
  },
  {
    code: 'pro',
    name: 'Pro',
    monthly_api_call_limit: 50000,
    monthly_ai_token_limit: 5000000,
    monthly_cost_budget_nano: 2000000000,
    api_call_price_nano: 1000000,
    input_token_price_nano: 300,
    cached_input_token_price_nano: 30,
    output_token_price_nano: 1500,
    pricing_version: 'v1',
    overage_price_nano: null,
    is_active: true,
  },
  {
    code: 'retired',
    name: 'Retired',
    monthly_api_call_limit: 1000,
    monthly_ai_token_limit: 100000,
    monthly_cost_budget_nano: 500000000,
    api_call_price_nano: 2000000,
    input_token_price_nano: 300,
    cached_input_token_price_nano: 30,
    output_token_price_nano: 1500,
    pricing_version: 'v1',
    overage_price_nano: null,
    is_active: false,
  },
];

                                                                   
function configurationOf(): ServiceConfiguration {
  const environment: NodeJS.ProcessEnv = {
    JWT_SECRET: 'meterline-test-signing-secret-value-0001',
    DATABASE_URL: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    DATABASE_STATEMENT_TIMEOUT_MS: '15000',
    MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
    STRIPE_PROTOCOL: 'http',
    PAYMENT_PROVIDER: 'mock',
    STRIPE_HOST: 'localhost',
    STRIPE_PORT: '9100',
    STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
    STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
    STRIPE_PLAN_PRICE_ID_PRO: PRICE_ID,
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

                                                                    
function actionOf(): { readonly action: CheckoutAction; readonly writes: string[][] } {
  const writes: string[][] = [];
  const client = new DatabaseClient({
    url: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    maxConnections: 1,
    statementTimeoutMs: 1000,
  });

  jest.spyOn(client, 'query').mockImplementation((text: string, values?: readonly unknown[]) => {
    if (!text.trimStart().startsWith('SELECT')) {
      writes.push([text, ...(values ?? [])].map((value) => String(value)));
      return Promise.resolve({ rows: [], rowCount: 0 });
    }
    if (text.includes('FROM subscriptions')) {
      return Promise.resolve({
        rows: [{ id: '8f2c1d90-1c4b-4b6f-9a3d-2c1b0a9f8e7d' }],
        rowCount: 1,
      });
    }
    if (text.includes('FROM plan_overage_prices')) {
      return Promise.resolve({ rows: [], rowCount: 0 });
    }
    if (text.includes('FROM checkout_sessions')) {
      return Promise.resolve({ rows: [], rowCount: 0 });
    }
    return Promise.resolve({ rows: [...PLAN_ROWS], rowCount: PLAN_ROWS.length });
  });

  const configuration = configurationOf();
  const action = new CheckoutAction(
    new PlanCatalogue(new ReadLayer(client)),
    new PaymentAdapter(configuration),
    configuration,
    new ProviderCustomerBinder(client, new ReadLayer(client)),
    new CheckoutStore(client, new ReadLayer(client)),
  );

  return { action, writes };
}

async function failureOf(work: () => Promise<unknown>): Promise<ServiceError> {
  const failure = await work().catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(ServiceError);
  return failure as ServiceError;
}

describe('the checkout action', () => {
  let double: PaymentDouble;

  beforeEach(() => {
    double = new PaymentDouble();
    double.install();
  });

  afterEach(() => {
    double.restore();
  });

  describe('UT-SUB-08 the plan the service may sell', () => {
    it('refuses an unknown plan, the base plan and a plan that is not offered', async () => {
      const { action } = actionOf();
      const codes = ['unknown-plan', 'free', 'retired'];

      for (const planCode of codes) {
        const failure = await failureOf(() => action.checkout(TENANT, { planCode }, undefined));

        expect(failure.code).toBe('INVALID_PLAN');
        expect(failure.details).toBeUndefined();
      }

      expect(double.calls).toBe(0);
    });

    it('refuses a request that does not name a plan', async () => {
      const { action } = actionOf();

      const failure = await failureOf(() => action.checkout(TENANT, {}, undefined));

      expect(failure.code).toBe('VALIDATION_ERROR');
      expect(double.calls).toBe(0);
    });

    it('sells the plan the operator configured a price for', async () => {
      const { action } = actionOf();

      const answer = await action.checkout(TENANT, { planCode: 'pro' }, 'caller-key-0001');

      expect(answer).toEqual({
        sessionId: 'cs_meterline_double_0001',
        checkoutUrl: 'https://checkout.meterline.local/session/cs_meterline_double_0001',
        planCode: 'pro',
        replayed: false,
      });
      expect(double.calls).toBe(1);
    });
  });

  describe('UT-SUB-08 the request the provider receives', () => {
    it('carries the configured price, the two return addresses, the tenant and the key', async () => {
      const { action } = actionOf();

      await action.checkout(TENANT, { planCode: 'pro' }, 'caller-key-0001');

      const request = double.lastRequest;
      expect(request?.url).toBe('http://localhost:9100/v1/checkout/sessions');
      expect(request?.headers['idempotency-key']).toBe('caller-key-0001');
      expect(request?.body['line_items']).toEqual([{ price: PRICE_ID, quantity: 1 }]);
      expect(request?.body['success_url']).toBe('http://localhost:3200/billing/success');
      expect(request?.body['cancel_url']).toBe('http://localhost:3200/billing/cancel');
      expect(request?.body['metadata']).toEqual({ tenantId: TENANT, planCode: 'pro' });
    });

    it('refuses a checkout that names no key, and asks the provider for nothing', async () => {
      const { action } = actionOf();

      const failure = await failureOf(() =>
        action.checkout(TENANT, { planCode: 'pro' }, undefined),
      );

      expect(failure.code).toBe('MISSING_IDEMPOTENCY_KEY');
      expect(double.calls).toBe(0);
    });

    it('records the provider customer identifier and the session, and nothing else', async () => {
      const { action, writes } = actionOf();

      await action.checkout(TENANT, { planCode: 'pro' }, 'caller-key-0001');

      expect(writes).toHaveLength(2);
      expect(writes[0]?.[0]).toBe(
        'UPDATE subscriptions SET provider_customer_id = $2 WHERE id = $1',
      );
      expect(writes[0]?.[1]).toBe('8f2c1d90-1c4b-4b6f-9a3d-2c1b0a9f8e7d');
      expect(writes[0]?.[2]).toBe('cus_meterline_double_0001');

                                                                                        
                           
      expect(writes[1]?.[0]).toContain('INSERT INTO checkout_sessions');
      expect(writes[1]?.[2]).toBe('caller-key-0001');
      expect(writes[1]?.[4]).toBe('cs_meterline_double_0001');
    });

    it('grants nothing: the tenant keeps the plan it had', async () => {
      const { action, writes } = actionOf();

      await action.checkout(TENANT, { planCode: 'pro' }, 'caller-key-0001');

      for (const write of writes) {
        expect(write[0]).not.toContain('plan_code');
        expect(write[0]).not.toContain('status');
        expect(write[0]).not.toContain('current_period');
      }
    });
  });

  describe('the provider failure', () => {
    it('changes nothing and writes no customer identifier', async () => {
      const { action, writes } = actionOf();
      double.failWith({ kind: 'status', status: 500 });

      const failure = await failureOf(() =>
        action.checkout(TENANT, { planCode: 'pro' }, 'caller-key-0001'),
      );

      expect(failure.code).toBe('PAYMENT_PROVIDER_ERROR');
      expect(writes).toHaveLength(0);
      expect(double.calls).toBe(1);
    });
  });
});
