import { StartupRefused, startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { validateConfiguration } from '../../src/config/validate';
import { CONNECTION_TIMEOUT_MS, IDLE_TIMEOUT_MS } from '../../src/database/database-client';
import { join } from 'node:path';

   
                                   
  
                                                                                           
                                                                                        
                                                                                     
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const DATABASE_URL = 'postgresql://meterline:a-password@127.0.0.1:5432/meterline';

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
  DATABASE_URL,
  DATABASE_STATEMENT_TIMEOUT_MS: '15000',
  MIGRATIONS_DIR: join(__dirname, '..', '..', 'db', 'migrations'),
};

function problems(environment: NodeJS.ProcessEnv): string[] {
  const result = validateConfiguration(environment);
  return result.ok ? [] : result.problems.map((problem) => problem.variable);
}

describe('the pool configuration contract', () => {
  it('reads the pool maximum from the environment', () => {
    const result = validateConfiguration({ ...COMPLETE_ENVIRONMENT, DATABASE_POOL_MAX: '4' });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.config.databasePoolMax).toBe(4);
  });

  it('defaults the pool maximum to ten when it is absent', () => {
    const result = validateConfiguration({ ...COMPLETE_ENVIRONMENT });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.config.databasePoolMax).toBe(10);
  });

  it('refuses the pool maximum by name when it is not a positive integer', () => {
    for (const value of ['0', '-1', 'not-a-number']) {
      const result = validateConfiguration({
        ...COMPLETE_ENVIRONMENT,
        DATABASE_POOL_MAX: value,
      });

      expect(result.ok).toBe(false);
      if (result.ok) {
        continue;
      }
      expect(result.problems).toHaveLength(1);
      expect(result.problems[0]?.variable).toBe('DATABASE_POOL_MAX');
      expect(result.problems[0]?.reason).not.toContain(value);
    }
  });

  it('reads the statement timeout from the environment', () => {
    const result = validateConfiguration({
      ...COMPLETE_ENVIRONMENT,
      DATABASE_STATEMENT_TIMEOUT_MS: '2500',
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.config.databaseStatementTimeoutMs).toBe(2500);
  });

  it('refuses a missing statement timeout by name, because the value has no default', () => {
    const environment = { ...COMPLETE_ENVIRONMENT };
    delete environment.DATABASE_STATEMENT_TIMEOUT_MS;

    const result = validateConfiguration(environment);

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]?.variable).toBe('DATABASE_STATEMENT_TIMEOUT_MS');
    expect(result.problems[0]?.remedy).not.toBe('');
  });

  it('refuses a statement timeout that is not a positive integer by name', () => {
    for (const value of ['0', '-1', 'not-a-number']) {
      const result = validateConfiguration({
        ...COMPLETE_ENVIRONMENT,
        DATABASE_STATEMENT_TIMEOUT_MS: value,
      });

      expect(result.ok).toBe(false);
      if (result.ok) {
        continue;
      }
      expect(result.problems).toHaveLength(1);
      expect(result.problems[0]?.variable).toBe('DATABASE_STATEMENT_TIMEOUT_MS');
      expect(result.problems[0]?.reason).not.toContain(value);
    }
  });

  it('requires the connection string, because the pool is built from it', () => {
    const environment = { ...COMPLETE_ENVIRONMENT };
    delete environment.DATABASE_URL;

    expect(problems(environment)).toContain('DATABASE_URL');
  });

  it('keeps the connection and idle timeouts out of the configuration', () => {
                                                                                      
    expect(CONNECTION_TIMEOUT_MS).toBe(5000);
    expect(IDLE_TIMEOUT_MS).toBe(10_000);

    const result = validateConfiguration({
      ...COMPLETE_ENVIRONMENT,
      DATABASE_CONNECTION_TIMEOUT_MS: '999',
      DATABASE_IDLE_TIMEOUT_MS: '999',
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(Object.keys(result.config)).not.toContain('databaseConnectionTimeoutMs');
    expect(Object.keys(result.config)).not.toContain('databaseIdleTimeoutMs');
  });

  it('refuses the start before the service accepts traffic', async () => {
    const environment = { ...COMPLETE_ENVIRONMENT };
    delete environment.DATABASE_STATEMENT_TIMEOUT_MS;

    const exit = jest.fn();
    const failure = await startService({ env: environment, exit }).catch((error: unknown) => error);

    if (!(failure instanceof StartupRefused)) {
                                                                                           
                                                                                    
      await (failure as RunningService).app.close();
    }

    expect(failure).toBeInstanceOf(StartupRefused);
    expect((failure as StartupRefused).problems.map((problem) => problem.variable)).toEqual([
      'DATABASE_STATEMENT_TIMEOUT_MS',
    ]);
    expect(exit).not.toHaveBeenCalled();
  });
});
