import { NestFactory } from '@nestjs/core';
import { join } from 'node:path';
import { AppModule } from '../../src/app.module';
import { validateConfiguration } from '../../src/config/validate';
import type { ServiceConfiguration } from '../../src/config/configuration';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { JobRunner } from '../../src/jobs/job-runner';
import { JOB_DEFINITIONS } from '../../src/jobs/registry';
import type { JobDefinition } from '../../src/jobs/registry';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                         
  
                                                                                      
                                                                                        
                                             
  
                                                                                          
                                                                                        
                                                         
   

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

describe("the operator's command", () => {
  let database: TestDatabase;
  let application: DatabaseClient;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('UT-OPS-27 asks the module for the jobs it runs', async () => {
    const context = await NestFactory.createApplicationContext(
      AppModule.forService(configurationFor(database.url), { scheduler: false }),
      { logger: false },
    );

    try {
      const definitions = context.get<readonly JobDefinition[]>(JOB_DEFINITIONS);

      console.log(
        'the jobs the module knows',
        definitions.map((entry) => entry.job.name),
      );

      expect(definitions.length).toBeGreaterThan(0);
      for (const definition of definitions) {
        expect(typeof definition.job.name).toBe('string');
        expect(definition.everyMs).toBeGreaterThan(0);
      }
    } finally {
      await context.close();
    }
  }, 120_000);

  it('UT-OPS-27 runs a job by name through the module own runner', async () => {
    const context = await NestFactory.createApplicationContext(
      AppModule.forService(configurationFor(database.url), { scheduler: false }),
      { logger: false },
    );

    try {
      const definitions = context.get<readonly JobDefinition[]>(JOB_DEFINITIONS);
      const definition = definitions.find((entry) => entry.job.name === 'outbox-dispatch');

      expect(definition).toBeDefined();

      const runner = context.get(JobRunner);
      const outcome = await runner.execute(definition?.job as never);

      console.log('the outcome', outcome);

      expect(outcome).toBe('succeeded');

                                                                            
      const runs = await application.query(
        'SELECT job_name, status FROM job_runs WHERE job_name = $1',
        ['outbox-dispatch'],
      );

      expect(runs.rows.length).toBeGreaterThan(0);
    } finally {
      await context.close();
    }
  }, 120_000);
});

   
                                              
  
                                                                                          
                                    
   
function configurationFor(url: string): ServiceConfiguration {
  return validated(url);
}

function validated(url: string): ServiceConfiguration {
  const result = validateConfiguration({
    DATABASE_URL: url,
    MIGRATIONS_DIR: MIGRATIONS,
    JWT_SECRET: 'meterline-test-signing-secret-value-0001',
    STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
    STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
    STRIPE_HOST: 'localhost',
    STRIPE_PORT: '9100',
    STRIPE_PROTOCOL: 'http',
    STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
    PUBLIC_BASE_URL: 'http://127.0.0.1:32180',
    PAYMENT_PROVIDER: 'mock',
    NODE_ENV: 'test',
    PORT: '32180',
    DATABASE_STATEMENT_TIMEOUT_MS: '15000',
  });

  if (!result.ok) {
    throw new Error(
      `The configuration is not valid: ${result.problems.map((p) => p.variable).join(', ')}`,
    );
  }

  return result.config;
}
