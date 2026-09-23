import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { daysOfPeriod } from '../../src/reporting/usage-days';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                  
  
                                                                                         
                                                                                         
                                                                            
   

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');
const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

describe('the month-by-day read', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let reads: ReadLayer;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 2,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();
    reads = new ReadLayer(application);
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-RPT-08 reads ten thousand events into the days of the month', async () => {
    const tenant = await application.query(
      'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
      ['Scale Co', `scale-${Date.now()}`],
    );
    const tenantId = tenant.rows[0]?.['id'] as string;

    await application.query(
      `INSERT INTO usage_events (
         id, tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, response_snapshot, provider,
         pricing_version, created_at
       )
       SELECT gen_random_uuid(), $1, 'scale-' || index, 'fingerprint-' || index,
              'api_call', 'api_call', 1, 2000000, $2::timestamptz, $3::timestamptz,
              '{}'::jsonb, 'internal', 'v1',
              $2::timestamptz + ((index % 28) || ' days')::interval
       FROM generate_series(1, 10000) AS index`,
      [tenantId, PERIOD_START, PERIOD_END],
    );

    const startedAt = performance.now();
    const days = await daysOfPeriod(reads, tenantId, PERIOD_START);
    const elapsedMs = performance.now() - startedAt;

    console.log('the month-by-day read', {
      events: 10000,
      days: days.length,
      elapsedMs: Math.round(elapsedMs),
    });

    expect(days.reduce((sum, day) => sum + day.apiCallQuantity, 0)).toBe(10000);
    expect(days.length).toBeGreaterThanOrEqual(28);
    expect(elapsedMs).toBeLessThan(150);
  }, 600_000);
});
