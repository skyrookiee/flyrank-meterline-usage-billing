import { join } from 'node:path';
import { validateConfiguration } from '../../src/config/validate';
import type { ServiceConfiguration } from '../../src/config/configuration';
import { ERROR_CATALOGUE } from '../../src/errors/catalogue';
import { ServiceError } from '../../src/errors/service-error';
import { PaymentAdapter } from '../../src/payments/payment-adapter';
import type { CheckoutSessionRequest } from '../../src/payments/payment-port';
import { captureLogLines, parseLogLines } from '../helpers/log-capture';
import { PaymentDouble } from '../helpers/payment-double';
import type { PaymentFault } from '../helpers/payment-double';

   
                                                        
  
                                                                                           
                                                                                           
   

const projectRoot = join(__dirname, '..', '..');

const CREDENTIAL = 'meterline-test-payment-key-value-0001';

const PROVIDER_MESSAGE = 'The provider refused the request.';

const TENANT_ID = '2b0d5a41-9d1f-4a1e-9d3a-0f1e2d3c4b5a';

const REQUEST: CheckoutSessionRequest = {
  tenantId: TENANT_ID,
  planCode: 'pro',
  priceId: 'price_local_plan_pro',
  successUrl: 'http://localhost:3200/billing/success',
  cancelUrl: 'http://localhost:3200/billing/cancel',
  idempotencyKey: 'checkout-key-0001',
  metadata: { tenantId: TENANT_ID, source: 'meterline' },
};

                                                                   
function configurationOf(overrides: Record<string, string> = {}): ServiceConfiguration {
  const environment: NodeJS.ProcessEnv = {
    JWT_SECRET: 'meterline-test-signing-secret-value-0001',
    DATABASE_URL: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    DATABASE_STATEMENT_TIMEOUT_MS: '15000',
    MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
    STRIPE_PROTOCOL: 'http',
    PAYMENT_PROVIDER: 'mock',
    STRIPE_HOST: 'localhost',
    STRIPE_PORT: '9100',
    STRIPE_SECRET_KEY: CREDENTIAL,
    STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
    STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
    PUBLIC_BASE_URL: 'http://localhost:3200',
    ...overrides,
  };

  const result = validateConfiguration(environment);
  if (!result.ok) {
    throw new Error(
      `the configuration was refused: ${result.problems.map((problem) => problem.variable).join(', ')}`,
    );
  }
  return result.config;
}

async function failureOf(work: () => Promise<unknown>): Promise<ServiceError> {
  const failure = await work().catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(ServiceError);
  return failure as ServiceError;
}

describe('the payment provider port', () => {
  let double: PaymentDouble;

  beforeEach(() => {
    double = new PaymentDouble();
    double.install();
  });

  afterEach(() => {
    double.restore();
  });

  describe('UT-SUB-05 the request shaping', () => {
    it('sends the request the provider needs and reads the session back', async () => {
      const adapter = new PaymentAdapter(configurationOf());

      const session = await adapter.createCheckoutSession(REQUEST);

      expect(double.calls).toBe(1);
      const request = double.lastRequest;
      expect(request?.url).toBe('http://localhost:9100/v1/checkout/sessions');
      expect(request?.method).toBe('POST');
      expect(request?.headers['authorization']).toBe(`Bearer ${CREDENTIAL}`);
      expect(request?.headers['idempotency-key']).toBe(REQUEST.idempotencyKey);
      expect(request?.body['success_url']).toBe(REQUEST.successUrl);
      expect(request?.body['cancel_url']).toBe(REQUEST.cancelUrl);
      expect(request?.body['line_items']).toEqual([{ price: REQUEST.priceId, quantity: 1 }]);
      expect(request?.body['metadata']).toEqual({
        tenantId: TENANT_ID,
        planCode: 'pro',
        source: 'meterline',
      });

      expect(session.sessionId).toBe('cs_meterline_double_0001');
      expect(session.url).toBe('https://checkout.meterline.local/session/cs_meterline_double_0001');
      expect(session.customerId).toBe('cus_meterline_double_0001');
    });

    it('answers an absent customer identifier as absent rather than as an empty string', async () => {
      double.answerSessionWith({ id: 'cs_0002', url: 'https://checkout.meterline.local/s/2' });
      const adapter = new PaymentAdapter(configurationOf());

      const session = await adapter.createCheckoutSession(REQUEST);

      expect(session.customerId).toBeNull();
    });

    it('reads a subscription and answers nothing for one the provider does not know', async () => {
      const adapter = new PaymentAdapter(configurationOf());

      const known = await adapter.readSubscription('sub_meterline_double_0001');
      const unknown = await adapter.readSubscription('sub_meterline_double_9999');

      expect(known?.subscriptionId).toBe('sub_meterline_double_0001');
      expect(known?.customerId).toBe('cus_meterline_double_0001');
      expect(known?.planCode).toBe('pro');
      expect(known?.status).toBe('active');
      expect(known?.cancelled).toBe(false);
      expect(unknown).toBeNull();
    });

    it('lists the subscriptions the provider knows', async () => {
      const adapter = new PaymentAdapter(configurationOf());

      const subscriptions = await adapter.listSubscriptions();

      expect(subscriptions).toHaveLength(1);
      expect(subscriptions[0]?.subscriptionId).toBe('sub_meterline_double_0001');
    });
  });

  describe('UT-SUB-01 the failure translation', () => {
    it('turns every provider fault into the one payment category', async () => {
      const faults: PaymentFault[] = [
        { kind: 'timeout' },
        { kind: 'refused' },
        { kind: 'status', status: 500 },
        { kind: 'unreadable' },
      ];

      for (const fault of faults) {
        const before = double.calls;
        double.failWith(fault);
        const adapter = new PaymentAdapter(configurationOf());

        const failure = await failureOf(() => adapter.createCheckoutSession(REQUEST));

        expect(failure.code).toBe('PAYMENT_PROVIDER_ERROR');
        expect(ERROR_CATALOGUE.PAYMENT_PROVIDER_ERROR).toBe(502);
        expect(double.calls).toBe(before + 1);
      }
    });

    it("discloses neither the credential nor the provider's own words", async () => {
      double.failWith({ kind: 'status', status: 500 });
      const adapter = new PaymentAdapter(configurationOf());

      const failure = await failureOf(() => adapter.createCheckoutSession(REQUEST));

      const serialised = JSON.stringify({
        code: failure.code,
        message: failure.message,
        details: failure.details ?? {},
      });
      expect(serialised).not.toContain(CREDENTIAL);
      expect(serialised).not.toContain(PROVIDER_MESSAGE);
    });

    it('keeps the cause in the log and out of the error', async () => {
      const capture = captureLogLines();
      let failure: ServiceError;
      try {
        double.failWith({ kind: 'refused' });
        const adapter = new PaymentAdapter(configurationOf());
        failure = await failureOf(() => adapter.createCheckoutSession(REQUEST));
      } finally {
        capture.restore();
      }

      const lines = parseLogLines(capture.lines).filter(
        (line) => line['event'] === 'payment.provider',
      );
      expect(lines).toHaveLength(1);
      expect(lines[0]?.['cause']).toBe('unreachable');
      expect(lines[0]?.['outcome']).toBe('failed');
      expect(capture.lines.join('')).not.toContain(CREDENTIAL);
      expect(capture.lines.join('')).not.toContain(PROVIDER_MESSAGE);

      expect(JSON.stringify(failure.details ?? {})).not.toContain('unreachable');
    });

    it('answers a call that outlives the deadline as a timeout rather than hanging', async () => {
      double.hold();
      const adapter = new PaymentAdapter(configurationOf({ PAYMENT_TIMEOUT_MS: '50' }));

      const failure = await failureOf(() => adapter.createCheckoutSession(REQUEST));

      expect(failure.code).toBe('PAYMENT_PROVIDER_ERROR');
      expect(double.calls).toBe(1);
    });
  });

  describe('the refusals before the provider is contacted', () => {
    it('refuses an incomplete request without making one', async () => {
      const adapter = new PaymentAdapter(configurationOf());
      const cases: { readonly field: string; readonly request: CheckoutSessionRequest }[] = [
        { field: 'priceId', request: { ...REQUEST, priceId: '' } },
        { field: 'tenantId', request: { ...REQUEST, tenantId: '' } },
        { field: 'planCode', request: { ...REQUEST, planCode: '' } },
        { field: 'idempotencyKey', request: { ...REQUEST, idempotencyKey: '' } },
        { field: 'successUrl', request: { ...REQUEST, successUrl: '/billing/success' } },
        { field: 'cancelUrl', request: { ...REQUEST, cancelUrl: 'not-a-url' } },
      ];

      for (const testCase of cases) {
        const failure = await failureOf(() => adapter.createCheckoutSession(testCase.request));

        expect(failure.code).toBe('VALIDATION_ERROR');
        expect(failure.details?.fields?.[0]?.field).toBe(testCase.field);
        expect(failure.details?.fields?.[0]?.reason).not.toBe('');
      }

      expect(double.calls).toBe(0);
    });

    it('names what was missing without echoing any value it was given', async () => {
      const adapter = new PaymentAdapter(configurationOf());

      const failure = await failureOf(() =>
        adapter.createCheckoutSession({
          ...REQUEST,
          priceId: '',
          tenantId: 'a-tenant-value-the-service-keeps-to-itself',
        }),
      );

      const serialised = JSON.stringify(failure.details ?? {});
      expect(serialised).toContain('priceId');
      expect(serialised).not.toContain('a-tenant-value-the-service-keeps-to-itself');
      expect(serialised).not.toContain(REQUEST.idempotencyKey);
      expect(serialised).not.toContain(CREDENTIAL);
    });

    it('refuses an answer it cannot use rather than returning half of it', async () => {
      const adapter = new PaymentAdapter(configurationOf());
      const cases: { readonly field: string; readonly payload: Record<string, unknown> }[] = [
        { field: 'sessionId', payload: { url: 'https://checkout.meterline.local/s/3' } },
        { field: 'url', payload: { id: 'cs_0003', url: '' } },
        { field: 'url', payload: { id: 'cs_0004', url: '/session/cs_0004' } },
      ];

      for (const testCase of cases) {
        double.answerSessionWith(testCase.payload);
        const failure = await failureOf(() => adapter.createCheckoutSession(REQUEST));

        expect(failure.code).toBe('PAYMENT_PROVIDER_ERROR');
        expect(failure.details?.fields?.[0]?.field).toBe(testCase.field);
      }
    });
  });

  describe('UT-SUB-06 the absence of an internal retry', () => {
    it('asks the provider once even when the provider fails', async () => {
      double.failWith({ kind: 'status', status: 500 });
      const adapter = new PaymentAdapter(configurationOf());

      await failureOf(() => adapter.createCheckoutSession(REQUEST));

      expect(double.calls).toBe(1);
    });

    it('asks the provider once when the provider refuses the connection', async () => {
      double.failWith({ kind: 'refused' });
      const adapter = new PaymentAdapter(configurationOf());

      await failureOf(() => adapter.createCheckoutSession(REQUEST));

      expect(double.calls).toBe(1);
    });
  });

  describe('the payment configuration', () => {
    it('names a missing payment variable and its remedy without echoing a value', () => {
      const environment: NodeJS.ProcessEnv = {
        JWT_SECRET: 'meterline-test-signing-secret-value-0001',
        DATABASE_URL: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
        STRIPE_PROTOCOL: 'http',
        PAYMENT_PROVIDER: 'stripe',
        STRIPE_HOST: 'localhost',
        STRIPE_PORT: '9100',
        STRIPE_SECRET_KEY: CREDENTIAL,
        STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
        STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
        PUBLIC_BASE_URL: 'http://localhost:3200',
      };
      delete environment['STRIPE_SECRET_KEY'];

      const result = validateConfiguration(environment);

      expect(result.ok).toBe(false);
      if (result.ok) {
        return;
      }
      expect(result.problems).toHaveLength(1);
      expect(result.problems[0]?.variable).toBe('STRIPE_SECRET_KEY');
      expect(result.problems[0]?.reason).toContain('STRIPE_SECRET_KEY');
      expect(result.problems[0]?.remedy).not.toBe('');
      expect(result.problems[0]?.reason).not.toContain(CREDENTIAL);
    });

    it('refuses a malformed payment variable by name', () => {
      const environment: NodeJS.ProcessEnv = {
        JWT_SECRET: 'meterline-test-signing-secret-value-0001',
        DATABASE_URL: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
        STRIPE_PROTOCOL: 'ftp',
        STRIPE_HOST: 'localhost',
        STRIPE_PORT: '9100',
        STRIPE_SECRET_KEY: CREDENTIAL,
        STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
      };

      const result = validateConfiguration(environment);

      expect(result.ok).toBe(false);
      if (result.ok) {
        return;
      }
      expect(result.problems[0]?.variable).toBe('STRIPE_PROTOCOL');
    });
  });
});
