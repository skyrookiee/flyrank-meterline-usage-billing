   
                                                       
  
                                                                                  
                                                                       
   

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRefused } from '../../src/database/migration-runner';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { FIRST, SECOND, MANY, storeOf } from './migrations-fixtures';
import { startFixture, stopFixture, database, admin, freshDatabase } from './migrations-setup';

beforeAll(() => {
  startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('holds the record in a table of the declared shape', async () => {
  const client = await freshDatabase('meterline_it_db_01_shape');
  const store = storeOf({ '0001_first.sql': FIRST });
  await new MigrationRunner(client, readMigrations(store)).apply();

  const columns = await client.query(
    `SELECT column_name, data_type, is_nullable, column_default
     FROM information_schema.columns
     WHERE table_name = 'schema_migrations' ORDER BY column_name`,
  );
  expect(columns.rows).toEqual([
    {
      column_name: 'applied_at',
      data_type: 'timestamp with time zone',
      is_nullable: 'NO',
      column_default: 'now()',
    },
    {
      column_name: 'checksum',
      data_type: 'text',
      is_nullable: 'NO',
      column_default: null,
    },
    {
      column_name: 'version',
      data_type: 'text',
      is_nullable: 'NO',
      column_default: null,
    },
  ]);

  const key = await client.query(
    `SELECT a.attname FROM pg_index i
     JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
     WHERE i.indrelid = 'schema_migrations'::regclass AND i.indisprimary`,
  );
  expect(key.rows.map((row) => row['attname'])).toEqual(['version']);

  await client.close();
});

it('refuses an applied migration whose content has changed, and changes nothing', async () => {
  const client = await freshDatabase('meterline_it_db_02_changed');
  const store = storeOf({ '0001_first.sql': FIRST, '0002_second.sql': SECOND });
  const runner = new MigrationRunner(client, readMigrations(store));
  await runner.apply();

  const before = await client.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' ORDER BY table_name`,
  );
  const recordedBefore = await client.query('SELECT version, checksum FROM schema_migrations');

  writeFileSync(join(store, '0002_second.sql'), `${SECOND}\n`, 'utf8');

                                                                                          
                                                   
  const altered = new MigrationRunner(client, readMigrations(store));
  await expect(altered.apply()).rejects.toBeInstanceOf(MigrationRefused);
  await expect(altered.apply()).rejects.toThrow(/0002_second/);

  const after = await client.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' ORDER BY table_name`,
  );
  expect(after.rows).toEqual(before.rows);

  const recordedAfter = await client.query('SELECT version, checksum FROM schema_migrations');
  expect(recordedAfter.rows).toEqual(recordedBefore.rows);

  await client.close();
});

it('applies a migration whose content is several statements', async () => {
  const client = await freshDatabase('meterline_it_db_01_many');
  const store = storeOf({ '0001_many.sql': MANY });

  const outcome = await new MigrationRunner(client, readMigrations(store)).apply();

  expect(outcome.applied).toEqual(['0001_many']);

  const tables = await client.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' ORDER BY table_name`,
  );
  expect(tables.rows.map((row) => row['table_name'])).toEqual([
    'meterline_many',
    'meterline_many_other',
    'schema_migrations',
  ]);

  const indexes = await client.query(
    `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' ORDER BY indexname`,
  );
  expect(indexes.rows.map((row) => row['indexname'])).toContain('meterline_many_id');

  await client.close();
});

it('applies each migration exactly once when two runners start together', async () => {
  const url = database.url.replace(/\/[^/]*$/, '/meterline_it_db_05');
  await admin.query('CREATE DATABASE meterline_it_db_05');
  const first = new DatabaseClient({ url, maxConnections: 2, statementTimeoutMs: 30_000 });
  const second = new DatabaseClient({ url, maxConnections: 2, statementTimeoutMs: 30_000 });
  const store = storeOf({ '0001_first.sql': FIRST, '0002_second.sql': SECOND });

  const [one, two] = await Promise.all([
    new MigrationRunner(first, readMigrations(store)).apply(),
    new MigrationRunner(second, readMigrations(store)).apply(),
  ]);

  const applied = [...one.applied, ...two.applied].sort();
  expect(applied).toEqual(['0001_first', '0002_second']);

  const recorded = await first.query('SELECT version FROM schema_migrations ORDER BY version');
  expect(recorded.rows.map((row) => row['version'])).toEqual(['0001_first', '0002_second']);

  await first.close();
  await second.close();
});

it('reports the difference between the recorded set and the expected set', async () => {
  const client = await freshDatabase('meterline_it_db_02_status');
  const store = storeOf({ '0001_first.sql': FIRST });
  const runner = new MigrationRunner(client, readMigrations(store));
  await runner.apply();

  const before = await runner.status();
  expect(before.pending).toEqual([]);
  expect(before.changed).toEqual([]);

  writeFileSync(join(store, '0002_second.sql'), SECOND, 'utf8');
  writeFileSync(join(store, '0001_first.sql'), `${FIRST}\n`, 'utf8');

  const after = await new MigrationRunner(client, readMigrations(store)).status();
  expect(after.recorded).toEqual(['0001_first']);
  expect(after.expected).toEqual(['0001_first', '0002_second']);
  expect(after.pending).toEqual(['0002_second']);
  expect(after.changed).toEqual(['0001_first']);

  const unchanged = await client.query('SELECT version, checksum FROM schema_migrations');
  expect(unchanged.rows).toHaveLength(1);

  await client.close();
});
