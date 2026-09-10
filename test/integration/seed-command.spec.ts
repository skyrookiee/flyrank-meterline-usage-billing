import { join } from 'node:path';
import { validateConfiguration } from '../../src/config/validate';
import type { ServiceConfiguration } from '../../src/config/configuration';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { seedDemoData } from '../../src/scripts/seed';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                   
  
                                                                                               
                                                                                       
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

describe('the seed command', () => {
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

  it('IT-OPS-01 creates the demo tenant, its owner account and its subscription', async () => {
    const outcome = await seedDemoData(configurationOf(), application);

    expect(outcome.created).toBe(true);
    expect(outcome.address).toBe('demo.owner@example.com');
    expect(outcome.password.length).toBeGreaterThanOrEqual(12);
    expect(outcome.accessToken.split('.')).toHaveLength(3);

    const tenants = await application.query('SELECT id, name, slug FROM tenants');
    expect(tenants.rows).toHaveLength(1);
    expect(tenants.rows[0]?.['slug']).toBe(outcome.tenantSlug);

    const users = await application.query('SELECT email, role FROM users');
    expect(users.rows).toHaveLength(1);
    expect(users.rows[0]?.['email']).toBe('demo.owner@example.com');
    expect(users.rows[0]?.['role']).toBe('owner');

    const subscriptions = await application.query('SELECT plan_code, status FROM subscriptions');
    expect(subscriptions.rows).toHaveLength(1);
    expect(subscriptions.rows[0]?.['plan_code']).toBe('free');
    expect(subscriptions.rows[0]?.['status']).toBe('active');
  }, 120_000);

  it('changes nothing when it is run again', async () => {
    const outcome = await seedDemoData(configurationOf(), application);

    expect(outcome.created).toBe(false);
    expect(outcome.address).toBe('demo.owner@example.com');

    const tenants = await application.query('SELECT id FROM tenants');
    const users = await application.query('SELECT id FROM users');
    const subscriptions = await application.query('SELECT id FROM subscriptions');
    expect(tenants.rows).toHaveLength(1);
    expect(users.rows).toHaveLength(1);
    expect(subscriptions.rows).toHaveLength(1);
  }, 120_000);

                                                                      
  function configurationOf(): ServiceConfiguration {
    const result = validateConfiguration({
      JWT_SECRET: SIGNING_SECRET,
      STRIPE_PROTOCOL: 'http',
      PAYMENT_PROVIDER: 'mock',
      STRIPE_HOST: 'localhost',
      STRIPE_PORT: '9100',
      STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
      STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
      STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
      PUBLIC_BASE_URL: 'http://localhost:3200',
      DATABASE_URL: database.url,
      DATABASE_STATEMENT_TIMEOUT_MS: '15000',
      MIGRATIONS_DIR: MIGRATIONS,
    });
    if (!result.ok) {
      throw new Error(
        `the configuration was refused: ${result.problems.map((p) => p.variable).join(', ')}`,
      );
    }
    return result.config;
  }
});
