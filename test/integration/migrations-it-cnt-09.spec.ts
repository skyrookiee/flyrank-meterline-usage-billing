   
                                                       
  
                                                                                  
                                                                       
   

import { MigrationRefused } from '../../src/database/migration-runner';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { FIRST, SECOND, BROKEN, storeOf } from './migrations-fixtures';
import { startFixture, stopFixture, freshDatabase } from './migrations-setup';

beforeAll(() => {
  startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-CNT-09 leaves no trace of a migration that fails partway', async () => {
  const client = await freshDatabase('meterline_it_db_02_broken');
  const store = storeOf({
    '0001_first.sql': FIRST,
    '0002_second.sql': SECOND,
    '0003_broken.sql': BROKEN,
  });
  const runner = new MigrationRunner(client, readMigrations(store));

  await expect(runner.apply()).rejects.toBeInstanceOf(MigrationRefused);
  await expect(runner.apply()).rejects.toThrow(/0003_broken/);
                                                                           
  await expect(runner.apply()).rejects.toThrow(/syntax error/i);

  const tables = await client.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' ORDER BY table_name`,
  );
  expect(tables.rows.map((row) => row['table_name'])).toEqual([
    'meterline_first',
    'meterline_second',
    'schema_migrations',
  ]);

  const recorded = await client.query('SELECT version FROM schema_migrations ORDER BY version');
  expect(recorded.rows.map((row) => row['version'])).toEqual(['0001_first', '0002_second']);

  await client.close();
});
