   
                                        
  
                                                                                      
                                                                                
   

import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { MIGRATIONS, PERIOD_START, PERIOD_END } from './usage-schema-fixtures';
import {
  startSchemaFixture,
  stopSchemaFixture,
  migratedDatabase,
  refuses,
  insertTenant,
} from './usage-schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
});

describe('the rollup', () => {
  it('refuses a second row for the same tenant, period and dimension', async () => {
    const client = await migratedDatabase('meterline_it_sch_06_a');
    const tenant = await insertTenant(client, 'acme');

    await client.query(
      `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenant, PERIOD_START, PERIOD_END, 'ai_token', 1552, 667200],
    );

    const refusal = await refuses(
      client,
      `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenant, PERIOD_START, PERIOD_END, 'ai_token', 1552, 667200],
    );
    expect(refusal.code).toBe('23505');
    expect(refusal.constraint).toBe('usage_rollups_tenant_period_dimension');

    const remaining = await client.query('SELECT count(*) AS total FROM usage_rollups');
    expect(Number(remaining.rows[0]?.['total'])).toBe(1);
  });

  it('accepts a different dimension, a different period and a different tenant', async () => {
    const client = await migratedDatabase('meterline_it_sch_06_b');
    const tenant = await insertTenant(client, 'acme');
    const other = await insertTenant(client, 'another');

    await client.query(
      `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenant, PERIOD_START, PERIOD_END, 'ai_token', 1552, 667200],
    );
    await client.query(
      `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenant, PERIOD_START, PERIOD_END, 'api_call', 1, 2000000],
    );
    await client.query(
      `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenant, '2026-02-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z', 'ai_token', 10, 10],
    );
    await client.query(
      `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      [other, PERIOD_START, PERIOD_END, 'ai_token', 10, 10],
    );

    const remaining = await client.query('SELECT count(*) AS total FROM usage_rollups');
    expect(Number(remaining.rows[0]?.['total'])).toBe(4);
  });

  it('refuses a negative quantity and a negative cost of its own', async () => {
    const client = await migratedDatabase('meterline_it_sch_06_c');
    const tenant = await insertTenant(client, 'acme');

    const quantity = await refuses(
      client,
      `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenant, PERIOD_START, PERIOD_END, 'ai_token', -1, 10],
    );
    expect(quantity.code).toBe('23514');
    expect(quantity.constraint).toBe('usage_rollups_quantity_non_negative');

    const cost = await refuses(
      client,
      `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenant, PERIOD_START, PERIOD_END, 'ai_token', 10, -1],
    );
    expect(cost.constraint).toBe('usage_rollups_cost_non_negative');

    const period = await refuses(
      client,
      `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenant, PERIOD_END, PERIOD_START, 'ai_token', 10, 10],
    );
    expect(period.constraint).toBe('usage_rollups_period_valid');

    const remaining = await client.query('SELECT count(*) AS total FROM usage_rollups');
    expect(Number(remaining.rows[0]?.['total'])).toBe(0);
  });
});

describe('the provenance', () => {
  it('records this increment’s migration with its checksum', async () => {
    const client = await migratedDatabase('meterline_it_sch_07_a');
    const runner = new MigrationRunner(client, readMigrations(MIGRATIONS));
    const expected = readMigrations(MIGRATIONS).map((migration) => migration.version);

    const status = await runner.status();

    expect(status.recorded).toEqual(expected);
    expect(status.pending).toEqual([]);
    expect(status.changed).toEqual([]);
    expect(status.unknown).toEqual([]);

    const rows = await client.query(
      'SELECT version, checksum, applied_at FROM schema_migrations ORDER BY version',
    );
    expect(rows.rows).toHaveLength(expected.length);
    for (const row of rows.rows) {
      expect(String(row['checksum'])).toMatch(/^[0-9a-f]{64}$/);
      expect(Number.isNaN(Date.parse(String(row['applied_at'])))).toBe(false);
    }
    console.log('the recorded set', rows.rows);
  });

  it('applies nothing on a second run', async () => {
    const client = await migratedDatabase('meterline_it_sch_07_b');
    const runner = new MigrationRunner(client, readMigrations(MIGRATIONS));
    const expected = readMigrations(MIGRATIONS).map((migration) => migration.version);

    const outcome = await runner.apply();

    expect(outcome.applied).toEqual([]);
    expect(outcome.alreadyApplied).toEqual(expected);
  });
});
