import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRefused, MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                
  
                                                                                          
                                                                                             
                                
   

const FIRST = 'CREATE TABLE meterline_first (id integer PRIMARY KEY, cost bigint NOT NULL);';
const SECOND = 'CREATE TABLE meterline_second (id integer PRIMARY KEY);';
const THIRD = 'CREATE TABLE meterline_third (id integer PRIMARY KEY);';
const BROKEN = `${THIRD}\nCREATE TABLE meterline_broken (id integer PRIMARY KEY);\nTHIS IS NOT SQL;`;

const MANY = `CREATE TABLE meterline_many (id integer PRIMARY KEY);
CREATE INDEX meterline_many_id ON meterline_many (id);
CREATE TABLE meterline_many_other (id integer PRIMARY KEY);
`;

const directories: string[] = [];

afterAll(() => {
  for (const directory of directories) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function storeOf(files: Record<string, string>): string {
  const directory = mkdtempSync(join(tmpdir(), 'meterline-store-'));
  directories.push(directory);
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(directory, name), content, 'utf8');
  }
  return directory;
}

describe('the migration runner', () => {
  let database: TestDatabase;
  let admin: DatabaseClient;
  const clients: DatabaseClient[] = [];

  beforeAll(() => {
    database = startTestDatabase();
    admin = new DatabaseClient({
      url: database.url,
      maxConnections: 2,
      statementTimeoutMs: 30_000,
    });
  }, 600_000);

  afterAll(async () => {
    for (const client of clients) {
      await client.close().catch(() => undefined);
    }
    await admin?.close().catch(() => undefined);
    database?.stop();
  });

                                                                             
  async function freshDatabase(name: string): Promise<DatabaseClient> {
    await admin.query(`CREATE DATABASE ${name}`);
    const client = new DatabaseClient({
      url: database.url.replace(/\/[^/]*$/, `/${name}`),
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    clients.push(client);
    return client;
  }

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
});
