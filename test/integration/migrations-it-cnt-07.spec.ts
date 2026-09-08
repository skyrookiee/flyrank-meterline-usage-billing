   
                                                       
  
                                                                                  
                                                                       
   

import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { FIRST, SECOND, storeOf } from './migrations-fixtures';
import { startFixture, stopFixture, freshDatabase } from './migrations-setup';

beforeAll(() => {
  startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-CNT-07 applies every migration in order and records each one', async () => {
  const client = await freshDatabase('meterline_it_db_01');
  const store = storeOf({ '0001_first.sql': FIRST, '0002_second.sql': SECOND });
  const runner = new MigrationRunner(client, readMigrations(store));

  const outcome = await runner.apply();

  expect(outcome.applied).toEqual(['0001_first', '0002_second']);
  expect(outcome.alreadyApplied).toEqual([]);

  const status = await runner.status();
  expect(status.recorded).toEqual(['0001_first', '0002_second']);
  expect(status.pending).toEqual([]);
  expect(status.changed).toEqual([]);
  expect(status.unknown).toEqual([]);

  const rows = await client.query(
    'SELECT version, checksum, applied_at FROM schema_migrations ORDER BY version',
  );
  expect(rows.rows).toHaveLength(2);
  for (const row of rows.rows) {
    expect(row['checksum']).toMatch(/^[0-9a-f]{64}$/);
    expect(row['applied_at']).toBeInstanceOf(Date);
  }

  await client.close();
});
