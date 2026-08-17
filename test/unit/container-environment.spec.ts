import { resolveContainerEnvironment } from '../../src/deployment/container-environment';

const workstation: NodeJS.ProcessEnv = {
  NODE_ENV: 'production',
  PORT: '3200',
  LOG_LEVEL: 'info',
  API_HOST_PORT: '3200',
  JWT_SECRET: 'meterline-unit-signing-secret-value-0001',
  OPENAI_API_KEY: 'meterline-unit-provider-key-value-0001',
  DATABASE_URL: 'postgresql://meterline:secret@db.example.internal:5432/meterline',
  WEBHOOK_TARGET_URL: 'http://stripe-mock.local:9100/v1/webhooks/stripe',
  POSTGRES_DB: 'meterline',
  POSTGRES_USER: 'meterline',
  POSTGRES_PASSWORD: 'secret',
};

describe('the container-scoped resolution', () => {
  it('resolves the database address to the container own loopback', () => {
    const resolved = resolveContainerEnvironment(workstation);

    expect(resolved.databaseUrl).toBe('postgresql://meterline:secret@127.0.0.1:5432/meterline');
    expect(resolved.databaseUrl).not.toContain('db.example.internal');
  });

  it('resolves the webhook target to the container own loopback', () => {
    const resolved = resolveContainerEnvironment(workstation);

    expect(resolved.webhookTargetUrl).toBe('http://127.0.0.1:3200/v1/webhooks/stripe');
    expect(resolved.webhookTargetUrl).not.toContain('stripe-mock.local');
  });

  it('leaves every other value unchanged', () => {
    const resolved = resolveContainerEnvironment(workstation);

    for (const [name, value] of Object.entries(workstation)) {
      if (name === 'DATABASE_URL' || name === 'WEBHOOK_TARGET_URL') {
        continue;
      }
      expect(resolved.values[name]).toBe(value);
    }
  });

  it('replaces the two addresses the operator file names for the workstation', () => {
    const resolved = resolveContainerEnvironment(workstation);

    expect(resolved.values.DATABASE_URL).toBe(resolved.databaseUrl);
    expect(resolved.values.WEBHOOK_TARGET_URL).toBe(resolved.webhookTargetUrl);
    expect(resolved.values.DATABASE_URL).not.toBe(workstation.DATABASE_URL);
    expect(resolved.values.WEBHOOK_TARGET_URL).not.toBe(workstation.WEBHOOK_TARGET_URL);
  });

  it('follows the port the application listens on', () => {
    const resolved = resolveContainerEnvironment({ ...workstation, PORT: '3300' });

    expect(resolved.webhookTargetUrl).toBe('http://127.0.0.1:3300/v1/webhooks/stripe');
    expect(resolved.databaseUrl).toContain(':5432/');
  });

  it('uses the image own database and user when the environment is silent', () => {
    const resolved = resolveContainerEnvironment({
      POSTGRES_PASSWORD: 'secret',
    });

    expect(resolved.databaseUrl).toBe('postgresql://meterline:secret@127.0.0.1:5432/meterline');
  });

  it('refuses an environment that carries no database password', () => {
    const { POSTGRES_PASSWORD: _password, ...withoutPassword } = workstation;

    expect(() => resolveContainerEnvironment(withoutPassword)).toThrow(/POSTGRES_PASSWORD/);
  });

  it('refuses a password that would break the connection string', () => {
    expect(() =>
      resolveContainerEnvironment({ ...workstation, POSTGRES_PASSWORD: 'pa:ss' }),
    ).toThrow(/POSTGRES_PASSWORD/);
  });
});
