   
                                              
  
                                                                                      
                                                                                
   

import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { MIGRATIONS } from './operational-schema-fixtures';
import {
  startSchemaFixture,
  stopSchemaFixture,
  migratedDatabase,
} from './operational-schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
});

describe('the provenance', () => {
  it('records this increment’s migration with its checksum', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_y');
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
    const client = await migratedDatabase('meterline_it_sch_03_z');
    const runner = new MigrationRunner(client, readMigrations(MIGRATIONS));
    const expected = readMigrations(MIGRATIONS).map((migration) => migration.version);

    const outcome = await runner.apply();

    expect(outcome.applied).toEqual([]);
    expect(outcome.alreadyApplied).toEqual(expected);
  });
});
