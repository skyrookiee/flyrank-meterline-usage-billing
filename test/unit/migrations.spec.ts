import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MigrationSetRefused, checksumOf, readMigrations } from '../../src/database/migrations';

   
                                      
  
                                                                                               
                                                                                               
                                            
   

const directories: string[] = [];

afterAll(() => {
  for (const directory of directories) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function storeOf(files: Record<string, string>): string {
  const directory = mkdtempSync(join(tmpdir(), 'meterline-migrations-'));
  directories.push(directory);
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(directory, name), content, 'utf8');
  }
  return directory;
}

describe('the checksum of a migration', () => {
  it('is the same over the same content, however often it is computed', () => {
    const content = 'CREATE TABLE example (id integer PRIMARY KEY);\n';

    expect(checksumOf(content)).toBe(checksumOf(content));
    expect(checksumOf(content)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('changes when one byte of the content changes', () => {
    const before = checksumOf('CREATE TABLE example (id integer PRIMARY KEY);\n');
    const after = checksumOf('CREATE TABLE example (id integer PRIMARY KEY);\n\n');

    expect(after).not.toBe(before);
  });

  it('is computed over the exact bytes that were read', () => {
    const directory = storeOf({ '0001_first.sql': 'SELECT 1;\n' });
    const migration = readMigrations(directory)[0];

    expect(migration?.checksum).toBe(checksumOf('SELECT 1;\n'));
  });

  it('does not depend on where the migration was read from or what it was called', () => {
    const first = readMigrations(storeOf({ '0001_first.sql': 'SELECT 1;\n' }));
    const second = readMigrations(storeOf({ '0001_second.sql': 'SELECT 1;\n' }));

    expect(first[0]?.checksum).toBe(second[0]?.checksum);
    expect(first[0]?.version).not.toBe(second[0]?.version);
  });
});

describe('the ordering rule of the migration set', () => {
  it('orders the migrations by their numeric prefix', () => {
    const directory = storeOf({
      '0003_third.sql': 'SELECT 3;\n',
      '0001_first.sql': 'SELECT 1;\n',
      '0002_second.sql': 'SELECT 2;\n',
    });

    const migrations = readMigrations(directory);

    expect(migrations.map((migration) => migration.version)).toEqual([
      '0001_first',
      '0002_second',
      '0003_third',
    ]);
    expect(migrations.map((migration) => migration.ordinal)).toEqual([1, 2, 3]);
  });

  it('refuses a migration that carries no numeric prefix', () => {
    const directory = storeOf({ 'schema.sql': 'SELECT 1;\n' });

    expect(() => readMigrations(directory)).toThrow(MigrationSetRefused);
    expect(() => readMigrations(directory)).toThrow(/schema/);
  });

  it('refuses two migrations that carry the same prefix', () => {
    const directory = storeOf({
      '0001_first.sql': 'SELECT 1;\n',
      '0001_second.sql': 'SELECT 2;\n',
    });

    expect(() => readMigrations(directory)).toThrow(MigrationSetRefused);
    expect(() => readMigrations(directory)).toThrow(/0001/);
  });

  it('refuses a set whose prefixes leave a gap', () => {
    const directory = storeOf({
      '0001_first.sql': 'SELECT 1;\n',
      '0003_third.sql': 'SELECT 3;\n',
    });

    expect(() => readMigrations(directory)).toThrow(MigrationSetRefused);
    expect(() => readMigrations(directory)).toThrow(/0003/);
  });

  it('ignores a file that is not a migration', () => {
    const directory = storeOf({ '0001_first.sql': 'SELECT 1;\n', 'notes.txt': 'hello\n' });

    expect(readMigrations(directory)).toHaveLength(1);
  });
});
