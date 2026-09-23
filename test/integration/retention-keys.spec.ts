import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { RetentionSweepJob } from '../../src/jobs/retention-sweep';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                               
  
                                                                                       
                                                                                       
                                                                                      
   

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

describe('the retention sweep', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let sweep: RetentionSweepJob;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 2,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();
    sweep = new RetentionSweepJob(application, {
      usageMonths: 13,
      providerEventDays: 90,
      jobRunDays: 30,
      alertDays: 90,
      checkoutSessionDays: 30,
    });
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-OPS-21 removes an old event and the key it carried, and keeps the recent one', async () => {
    const tenant = await application.query(
      'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
      ['Retention Co', `retention-${Date.now()}`],
    );
    const tenantId = tenant.rows[0]?.['id'] as string;

    await application.query(
      `INSERT INTO usage_events (
         id, tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, response_snapshot, provider,
         pricing_version, created_at
       ) VALUES
         (gen_random_uuid(), $1, 'retention-old', 'old', 'api_call', 'api_call', 1, 2000000,
          now() - interval '14 months', now() - interval '13 months', '{}'::jsonb, 'internal',
          'v1', now() - interval '14 months'),
         (gen_random_uuid(), $1, 'retention-new', 'new', 'api_call', 'api_call', 1, 2000000,
          now(), now() + interval '1 month', '{}'::jsonb, 'internal', 'v1', now())`,
      [tenantId],
    );

    const outcome = await sweep.sweep();
    const remaining = await application.query(
      'SELECT idempotency_key FROM usage_events WHERE tenant_id = $1 ORDER BY idempotency_key',
      [tenantId],
    );

    console.log('the retention outcome', outcome);
    expect(outcome.usageEvents).toBeGreaterThanOrEqual(1);
    expect(remaining.rows.map((row) => row['idempotency_key'])).toEqual(['retention-new']);
  }, 600_000);
});
