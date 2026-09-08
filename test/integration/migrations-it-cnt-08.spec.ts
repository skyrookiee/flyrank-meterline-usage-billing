   
                                                       
  
                                                                                  
                                                                       
   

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

it('IT-CNT-08 applies nothing on a second run and writes no row', async () => {
  const client = await freshDatabase('meterline_it_db_02');
  const store = storeOf({ '0001_first.sql': FIRST, '0002_second.sql': SECOND });
  const runner = new MigrationRunner(client, readMigrations(store));

  await runner.apply();
  const before = await client.query('SELECT version, applied_at FROM schema_migrations');

  const outcome = await runner.apply();

  expect(outcome.applied).toEqual([]);
  expect(outcome.alreadyApplied).toEqual(['0001_first', '0002_second']);

  const after = await client.query('SELECT version, applied_at FROM schema_migrations');
  expect(after.rows).toEqual(before.rows);

  await client.close();
});
