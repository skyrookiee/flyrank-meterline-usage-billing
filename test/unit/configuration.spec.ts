import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { publicConfiguration } from '../../src/config/configuration';
import { RULES } from '../../src/config/contract';
import { redact, REDACTED } from '../../src/logging/redact';
import { validateConfiguration } from '../../src/config/validate';

const projectRoot = join(__dirname, '..', '..');
const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';

const COMPLETE_ENVIRONMENT: NodeJS.ProcessEnv = {
  JWT_SECRET: SIGNING_SECRET,
  STRIPE_PROTOCOL: 'http',
  PAYMENT_PROVIDER: 'mock',
  STRIPE_HOST: 'localhost',
  STRIPE_PORT: '9100',
  STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
  STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
  STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
  PUBLIC_BASE_URL: 'http://localhost:3200',
  DATABASE_URL: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
  DATABASE_STATEMENT_TIMEOUT_MS: '15000',
  MIGRATIONS_DIR: join(projectRoot, 'db', 'migrations'),
};

function generateSecret(): string {
  const result = spawnSync(
    process.execPath,
    ['-r', 'ts-node/register/transpile-only', 'src/scripts/generate-secret.ts'],
    { cwd: projectRoot, encoding: 'utf8' },
  );
  expect(result.status).toBe(0);
  return result.stdout.trim();
}

describe('the configuration contract', () => {
  it('UT-OPS-05 names every required variable that is missing, with its remedy', () => {
    for (const rule of RULES.filter((candidate) => candidate.mandatory)) {
      const environment: NodeJS.ProcessEnv = { ...COMPLETE_ENVIRONMENT };
      delete environment[rule.name];

      const result = validateConfiguration(environment);

      expect(result.ok).toBe(false);
      if (result.ok) {
        continue;
      }
      expect(result.problems).toHaveLength(1);
      expect(result.problems[0]?.variable).toBe(rule.name);
      expect(result.problems[0]?.reason).toContain(rule.name);
      expect(result.problems[0]?.remedy).not.toBe('');
      expect(result.problems[0]?.reason).not.toContain(SIGNING_SECRET);
      expect(result.problems[0]?.remedy).not.toContain(SIGNING_SECRET);
    }
  });

  it('UT-OPS-06 rejects a malformed value by name and without echoing the value', () => {
    const cases: { variable: string; value: string }[] = [
      { variable: 'OPENAI_REASONING_EFFORT', value: 'none' },
      { variable: 'JWT_SECRET', value: 'too-short' },
      { variable: 'PORT', value: 'not-a-number' },
      { variable: 'DATABASE_URL', value: 'https://database.invalid/meterline' },
      { variable: 'PUBLIC_BASE_URL', value: '/relative/path' },
    ];

    for (const testCase of cases) {
      const result = validateConfiguration({
        ...COMPLETE_ENVIRONMENT,
        [testCase.variable]: testCase.value,
      });

      expect(result.ok).toBe(false);
      if (result.ok) {
        continue;
      }
      expect(result.problems).toHaveLength(1);
      expect(result.problems[0]?.variable).toBe(testCase.variable);
      expect(result.problems[0]?.reason).not.toContain(testCase.value);
      expect(result.problems[0]?.remedy).not.toContain(testCase.value);
    }
  });

  it('UT-OPS-07 reports every required variable exactly once for an empty environment', () => {
    const result = validateConfiguration({});

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    const required = RULES.filter((rule) => rule.mandatory).map((rule) => rule.name);
                                                                                        
                                                         
    expect(result.problems.map((problem) => problem.variable)).toEqual([
      ...required,
      'STRIPE_SECRET_KEY',
      'STRIPE_PLAN_PRICE_ID_PRO',
    ]);
  });

  it('accepts the local providers without a Stripe key or price', () => {
    for (const provider of ['mock', 'standin']) {
      const environment: NodeJS.ProcessEnv = {
        ...COMPLETE_ENVIRONMENT,
        PAYMENT_PROVIDER: provider,
      };
      delete environment.STRIPE_SECRET_KEY;
      delete environment.STRIPE_PLAN_PRICE_ID_PRO;

      const result = validateConfiguration(environment);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.config.stripeSecretKey.value()).toBe('');
        expect(result.config.stripePlanPriceIdPro).toBe('');
      }
    }
  });

  it('requires the Stripe key and price when the provider is stripe', () => {
    const environment: NodeJS.ProcessEnv = {
      ...COMPLETE_ENVIRONMENT,
      PAYMENT_PROVIDER: 'stripe',
    };
    delete environment.STRIPE_SECRET_KEY;
    delete environment.STRIPE_PLAN_PRICE_ID_PRO;

    const result = validateConfiguration(environment);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems.map((problem) => problem.variable)).toEqual([
        'STRIPE_SECRET_KEY',
        'STRIPE_PLAN_PRICE_ID_PRO',
      ]);
    }
  });

  it('refuses both local providers in production', () => {
    for (const provider of ['mock', 'standin']) {
      const result = validateConfiguration({
        ...COMPLETE_ENVIRONMENT,
        NODE_ENV: 'production',
        PAYMENT_PROVIDER: provider,
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.problems.map((problem) => problem.variable)).toContain('PAYMENT_PROVIDER');
      }
    }
  });

  it('resolves every documented default from a complete environment', () => {
    const result = validateConfiguration({ ...COMPLETE_ENVIRONMENT });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const config = result.config;
    expect(config.port).toBe(3200);
    expect(config.logLevel).toBe('info');
    expect(config.shutdownTimeoutMs).toBe(10000);
    expect(config.sessionTtlHours).toBe(24);
    expect(config.argon2MemoryKib).toBe(19456);
    expect(config.argon2Iterations).toBe(2);
    expect(config.argon2Parallelism).toBe(1);
    expect(config.databasePoolMax).toBe(10);
    expect(config.aiTransport).toBe('responses');
    expect(config.aiTimeoutMs).toBe(30000);
    expect(config.aiMaxConcurrencyPerTenant).toBe(4);
    expect(config.aiMaxPromptChars).toBe(8000);
    expect(config.stripeWebhookToleranceSeconds).toBe(300);
    expect(config.stripeHost).toBe('localhost');
    expect(config.stripePort).toBe(9100);
    expect(config.stripeProtocol).toBe('http');
    expect(config.publicBaseUrl).toBe('http://localhost:3200');
    expect(config.paymentTimeoutMs).toBe(15000);
    expect(config.nodeEnv).toBeUndefined();
  });

  it('refuses a hash cost that is not a positive integer, by name', () => {
    for (const variable of ['ARGON2_MEMORY_KIB', 'ARGON2_ITERATIONS', 'ARGON2_PARALLELISM']) {
      for (const value of ['0', '-1', '1.5', 'many']) {
        const result = validateConfiguration({ ...COMPLETE_ENVIRONMENT, [variable]: value });

        expect(result.ok).toBe(false);
        if (result.ok) {
          continue;
        }
        expect(result.problems).toHaveLength(1);
        expect(result.problems[0]?.variable).toBe(variable);
        expect(result.problems[0]?.reason).toContain(variable);
        expect(result.problems[0]?.remedy).toContain(variable);
      }
    }
  });

  it('UT-OPS-07 refuses an unknown log level and lists the permitted levels', () => {
    const result = validateConfiguration({ ...COMPLETE_ENVIRONMENT, LOG_LEVEL: 'verbose' });

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]?.variable).toBe('LOG_LEVEL');
    expect(result.problems[0]?.reason).toContain('debug');
    expect(result.problems[0]?.reason).toContain('warn');
    expect(result.problems[0]?.reason).toContain('error');
  });

  it('UT-OPS-08 keeps every secret out of the serialised configuration', () => {
    const result = validateConfiguration({
      ...COMPLETE_ENVIRONMENT,
      DATABASE_URL: 'postgresql://user:password@localhost:5432/meterline',
      OPENAI_API_KEY: 'an-api-key-value',
      STRIPE_SECRET_KEY: 'a-stripe-secret',
      STRIPE_WEBHOOK_SECRET: 'a-webhook-secret',
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const serialised = JSON.stringify(result.config);
    for (const secret of [
      SIGNING_SECRET,
      'an-api-key-value',
      'a-stripe-secret',
      'a-webhook-secret',
      'password@localhost',
    ]) {
      expect(serialised).not.toContain(secret);
    }
    expect(serialised).not.toContain('jwtSecret');
    expect(serialised).not.toContain('databaseUrl');
    expect(serialised).not.toContain('openaiApiKey');
    expect(serialised).not.toContain('stripeSecretKey');
    expect(serialised).not.toContain('stripeWebhookSecret');
  });

  it('carries no secret field in the public configuration', () => {
    const result = validateConfiguration({ ...COMPLETE_ENVIRONMENT });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const publicView = publicConfiguration(result.config);
    const keys = Object.keys(publicView);

    for (const secretField of [
      'jwtSecret',
      'databaseUrl',
      'openaiApiKey',
      'stripeSecretKey',
      'stripeWebhookSecret',
    ]) {
      expect(keys).not.toContain(secretField);
    }
    expect(publicView.port).toBe(3200);
    expect(publicView.logLevel).toBe('info');
  });

  it('UT-OPS-08 replaces a secret value with the placeholder and leaves every other value alone', () => {
    const redacted = redact({
      jwtSecret: SIGNING_SECRET,
      port: 3200,
      nested: { stripeSecretKey: 'a-stripe-secret', name: 'meterline' },
    }) as Record<string, unknown>;

    expect(redacted['jwtSecret']).toBe(REDACTED);
    expect(redacted['port']).toBe(3200);
    const nested = redacted['nested'] as Record<string, unknown>;
    expect(nested['stripeSecretKey']).toBe(REDACTED);
    expect(nested['name']).toBe('meterline');
  });

  it('generates a different usable secret each time and writes nothing', () => {
    const before = readdirSync(projectRoot);

    const first = generateSecret();
    const second = generateSecret();

    expect(first).not.toBe(second);
    expect(first.length).toBeGreaterThanOrEqual(32);
    expect(second.length).toBeGreaterThanOrEqual(32);
    expect(validateConfiguration({ ...COMPLETE_ENVIRONMENT, JWT_SECRET: first }).ok).toBe(true);
    expect(validateConfiguration({ ...COMPLETE_ENVIRONMENT, JWT_SECRET: second }).ok).toBe(true);
    expect(readdirSync(projectRoot)).toEqual(before);
  });
});
