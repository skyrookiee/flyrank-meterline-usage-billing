import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                     
  
                                                                                          
                                                                                             
                                                     
   

const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');

const TENANTS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'name', type: 'text', nullable: 'NO', default: null },
  { name: 'slug', type: 'text', nullable: 'NO', default: null },
  { name: 'status', type: 'tenant_status', nullable: 'NO', default: 'active' },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'updated_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
];

const USERS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'email', type: 'citext', nullable: 'NO', default: null },
  { name: 'password_hash', type: 'text', nullable: 'NO', default: null },
  { name: 'role', type: 'text', nullable: 'NO', default: 'owner' },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'updated_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
];

interface Refusal {
  readonly code: string;
  readonly constraint: string | undefined;
  readonly message: string;
}

                                                               
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('the tenancy and identity schema', () => {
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

                                                      
  function urlOf(name: string): string {
    return database.url.replace(/\/[^/]*$/, `/${name}`);
  }

                                                                         
  async function migratedDatabase(name: string): Promise<DatabaseClient> {
    await admin.query(`CREATE DATABASE ${name}`);
    const client = new DatabaseClient({
      url: urlOf(name),
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    clients.push(client);
    await new MigrationRunner(client, readMigrations(MIGRATIONS)).apply();
    return client;
  }

                                                                                            
  async function refuses(
    client: DatabaseClient,
    text: string,
    values: readonly unknown[] = [],
  ): Promise<Refusal> {
    try {
      await client.query(text, values);
    } catch (error) {
      const failure = error as { code?: string; constraint?: string; message?: string };
      return {
        code: failure.code ?? '',
        constraint: failure.constraint,
        message: failure.message ?? '',
      };
    }
    throw new Error('The statement was accepted, and it should have been refused.');
  }

  async function insertTenant(client: DatabaseClient, name: string, slug: string): Promise<string> {
    const answer = await client.query(
      'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
      [name, slug],
    );
    return String(answer.rows[0]?.['id']);
  }

  describe('the catalogue', () => {
    it('IT-SCH-01 has the extension, the domain and the two tables', async () => {
      const client = await migratedDatabase('meterline_it_sch_01_a');

      const extensions = await client.query(
        "SELECT extname FROM pg_extension WHERE extname = 'citext'",
      );
      expect(extensions.rows.map((row) => row['extname'])).toEqual(['citext']);

      const domain = await client.query(
        `SELECT e.enumlabel FROM pg_type t
         JOIN pg_enum e ON e.enumtypid = t.oid
         WHERE t.typname = 'tenant_status' ORDER BY e.enumsortorder`,
      );
      expect(domain.rows.map((row) => row['enumlabel'])).toEqual(['active', 'suspended']);

      const tables = await client.query(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name IN ('tenants', 'users')
         ORDER BY table_name`,
      );
      expect(tables.rows.map((row) => row['table_name'])).toEqual(['tenants', 'users']);
    });

    it('has every column with the stated type, nullability and default', async () => {
      const client = await migratedDatabase('meterline_it_sch_01_b');

      for (const [table, expected] of [
        ['tenants', TENANTS_COLUMNS],
        ['users', USERS_COLUMNS],
      ] as const) {
        const columns = await client.query(
          `SELECT column_name, udt_name, is_nullable, column_default
           FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = $1
           ORDER BY ordinal_position`,
          [table],
        );

        expect(columns.rows.map((row) => row['column_name'])).toEqual(
          expected.map((column) => column.name),
        );
        expect(columns.rows.map((row) => row['udt_name'])).toEqual(
          expected.map((column) => column.type),
        );
        expect(columns.rows.map((row) => row['is_nullable'])).toEqual(
          expected.map((column) => column.nullable),
        );

        for (const [index, column] of expected.entries()) {
          const actual = columns.rows[index]?.['column_default'];
          if (column.default === null) {
            expect(actual).toBeNull();
          } else {
            expect(String(actual)).toContain(column.default);
          }
        }
      }
    });

    it('has every named constraint and every named index', async () => {
      const client = await migratedDatabase('meterline_it_sch_01_c');

      const constraints = await client.query(
        `SELECT conname FROM pg_constraint
         WHERE conrelid IN ('tenants'::regclass, 'users'::regclass)
         ORDER BY conname`,
      );
      const names = constraints.rows.map((row) => row['conname']);

      expect(names).toContain('tenants_name_not_blank');
      expect(names).toContain('tenants_slug_format');
      expect(names).toContain('users_password_hash_not_blank');
      expect(names).toContain('users_role_valid');
      expect(names).toContain('users_tenant_id_fkey');

      const indexes = await client.query(
        `SELECT indexname, indexdef FROM pg_indexes
         WHERE schemaname = 'public' AND tablename IN ('tenants', 'users')
         ORDER BY indexname`,
      );
      const defined = new Map(
        indexes.rows.map((row) => [String(row['indexname']), String(row['indexdef'])]),
      );

      expect(defined.get('tenants_slug_key')).toContain('CREATE UNIQUE INDEX');
      expect(defined.get('users_email_key')).toContain('CREATE UNIQUE INDEX');
      expect(defined.get('users_tenant_id_idx')).toContain('CREATE INDEX');

      console.log('the indexes', [...defined.entries()]);
      console.log('the constraints', names);
    });

    it('never lets a floating-point or exact-numeric column into the schema', async () => {
      const client = await migratedDatabase('meterline_it_sch_01_d');

      const floats = await client.query(
        `SELECT table_name, column_name, data_type FROM information_schema.columns
         WHERE table_schema = 'public'
           AND data_type IN ('real', 'double precision', 'numeric', 'decimal')
         ORDER BY table_name, column_name`,
      );

      expect(floats.rows).toEqual([]);
    });

    it('never cascades a tenant reference', async () => {
      const client = await migratedDatabase('meterline_it_sch_01_e');

      const reference = await client.query(
        `SELECT confdeltype FROM pg_constraint WHERE conname = 'users_tenant_id_fkey'`,
      );

      expect(reference.rows[0]?.['confdeltype']).toBe('r');
    });
  });

  describe('the rows', () => {
    it('creates a tenant and a user and reads them back', async () => {
      const client = await migratedDatabase('meterline_it_sch_02_a');

      const tenant = await client.query(
        `INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id, name, slug, status`,
        ['Acme Instruments', 'acme-instruments'],
      );
      const row = tenant.rows[0];
      const tenantId = String(row?.['id']);

      expect(tenantId).toMatch(/^[0-9a-f-]{36}$/);
      expect(row?.['name']).toBe('Acme Instruments');
      expect(row?.['slug']).toBe('acme-instruments');
      expect(row?.['status']).toBe('active');

      const user = await client.query(
        `INSERT INTO users (tenant_id, email, password_hash) VALUES ($1, $2, $3)
         RETURNING id, tenant_id, email, role`,
        [tenantId, 'Owner@Example.test', 'argon2id$hash'],
      );
      const person = user.rows[0];

      expect(String(person?.['id'])).toMatch(/^[0-9a-f-]{36}$/);
      expect(String(person?.['tenant_id'])).toBe(tenantId);
      expect(person?.['email']).toBe('Owner@Example.test');
      expect(person?.['role']).toBe('owner');

      const readBack = await client.query(
        'SELECT count(*) AS total FROM users WHERE tenant_id = $1',
        [tenantId],
      );
      expect(Number(readBack.rows[0]?.['total'])).toBe(1);
    });

    it('generates the tenant identifier rather than taking one from the writer', async () => {
      const client = await migratedDatabase('meterline_it_sch_02_b');

      const first = await insertTenant(client, 'First Company', 'first-company');
      const second = await insertTenant(client, 'Second Company', 'second-company');

      expect(first).not.toBe(second);
      expect(first).toMatch(/^[0-9a-f-]{36}$/);
    });
  });

  describe('the refusals', () => {
    it('refuses a tenant without a usable name', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_a');

      for (const name of ['   ', 'a', 'x'.repeat(121)]) {
        const refusal = await refuses(client, 'INSERT INTO tenants (name, slug) VALUES ($1, $2)', [
          name,
          'a-company',
        ]);

        expect(refusal.code).toBe('23514');
        expect(refusal.constraint).toBe('tenants_name_not_blank');
      }

      const remaining = await client.query('SELECT count(*) AS total FROM tenants');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });

    it('refuses a tenant with a malformed slug', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_b');

      for (const slug of ['Acme', 'acme corp', 'acme-', '-acme', 'acme--corp']) {
        const refusal = await refuses(client, 'INSERT INTO tenants (name, slug) VALUES ($1, $2)', [
          'Acme Instruments',
          slug,
        ]);

        expect(refusal.code).toBe('23514');
        expect(refusal.constraint).toBe('tenants_slug_format');
      }

      const remaining = await client.query('SELECT count(*) AS total FROM tenants');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });

    it('refuses two tenants that share a slug', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_c');

      await insertTenant(client, 'Acme Instruments', 'acme');

      const refusal = await refuses(client, 'INSERT INTO tenants (name, slug) VALUES ($1, $2)', [
        'Another Company',
        'acme',
      ]);
      expect(refusal.code).toBe('23505');
      expect(refusal.constraint).toBe('tenants_slug_key');

      const remaining = await client.query('SELECT count(*) AS total FROM tenants');
      expect(Number(remaining.rows[0]?.['total'])).toBe(1);

      await insertTenant(client, 'Another Company', 'another-company');
    });

    it('refuses an email that differs only in case', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_d');

      const tenant = await insertTenant(client, 'Acme Instruments', 'acme');
      const other = await insertTenant(client, 'Another Company', 'another');

      await client.query(
        'INSERT INTO users (tenant_id, email, password_hash) VALUES ($1, $2, $3)',
        [tenant, 'owner@example.test', 'argon2id$hash'],
      );

      const refusal = await refuses(
        client,
        'INSERT INTO users (tenant_id, email, password_hash) VALUES ($1, $2, $3)',
        [tenant, 'Owner@Example.test', 'argon2id$hash'],
      );
      expect(refusal.code).toBe('23505');
      expect(refusal.constraint).toBe('users_email_key');

                                                               
      const elsewhere = await refuses(
        client,
        'INSERT INTO users (tenant_id, email, password_hash) VALUES ($1, $2, $3)',
        [other, 'owner@example.test', 'argon2id$hash'],
      );
      expect(elsewhere.code).toBe('23505');
      expect(elsewhere.constraint).toBe('users_email_key');

      const stored = await client.query('SELECT email FROM users ORDER BY email');
      expect(stored.rows.map((row) => row['email'])).toEqual(['owner@example.test']);
    });

    it('refuses a user without a tenant', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_e');

      const missing = await refuses(
        client,
        'INSERT INTO users (tenant_id, email, password_hash) VALUES ($1, $2, $3)',
        ['00000000-0000-0000-0000-000000000000', 'owner@example.test', 'argon2id$hash'],
      );
      expect(missing.code).toBe('23503');
      expect(missing.constraint).toBe('users_tenant_id_fkey');

      const absent = await refuses(
        client,
        'INSERT INTO users (tenant_id, email, password_hash) VALUES ($1, $2, $3)',
        [null, 'owner@example.test', 'argon2id$hash'],
      );
      expect(absent.code).toBe('23502');
      expect(absent.message).toContain('tenant_id');
    });

    it('refuses the deletion of a tenant that still has users', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_f');

      const tenant = await insertTenant(client, 'Acme Instruments', 'acme');
      await client.query(
        'INSERT INTO users (tenant_id, email, password_hash) VALUES ($1, $2, $3)',
        [tenant, 'owner@example.test', 'argon2id$hash'],
      );

      const refusal = await refuses(client, 'DELETE FROM tenants WHERE id = $1', [tenant]);
      expect(refusal.code).toBe('23503');
      expect(refusal.constraint).toBe('users_tenant_id_fkey');

      const people = await client.query('SELECT count(*) AS total FROM users');
      expect(Number(people.rows[0]?.['total'])).toBe(1);
    });

    it('refuses a user without a password hash and with a role outside the set', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_g');

      const tenant = await insertTenant(client, 'Acme Instruments', 'acme');

      const blank = await refuses(
        client,
        'INSERT INTO users (tenant_id, email, password_hash) VALUES ($1, $2, $3)',
        [tenant, 'owner@example.test', ''],
      );
      expect(blank.code).toBe('23514');
      expect(blank.constraint).toBe('users_password_hash_not_blank');

      const role = await refuses(
        client,
        'INSERT INTO users (tenant_id, email, password_hash, role) VALUES ($1, $2, $3, $4)',
        [tenant, 'owner@example.test', 'argon2id$hash', 'administrator'],
      );
      expect(role.code).toBe('23514');
      expect(role.constraint).toBe('users_role_valid');

      const remaining = await client.query('SELECT count(*) AS total FROM users');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });

    it('refuses a tenant with a status outside the set', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_h');

      const refusal = await refuses(
        client,
        'INSERT INTO tenants (name, slug, status) VALUES ($1, $2, $3)',
        ['Acme Instruments', 'acme', 'closed'],
      );

      expect(refusal.code).toBe('22P02');
      expect(refusal.message).toContain('tenant_status');
      expect(refusal.message).toContain('closed');
    });

    it('refuses a duplicated slug even when two writers race for it', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_i');
      const other = new DatabaseClient({
        url: urlOf('meterline_it_sch_03_i'),
        maxConnections: 2,
        statementTimeoutMs: 30_000,
      });
      clients.push(other);

                                                                                           
      const first = client.transaction(async (tx) => {
        await tx.query('INSERT INTO tenants (name, slug) VALUES ($1, $2)', [
          'First Company',
          'raced',
        ]);
        await wait(300);
      });
      await wait(100);

      const refusal = await refuses(other, 'INSERT INTO tenants (name, slug) VALUES ($1, $2)', [
        'Second Company',
        'raced',
      ]);
      await first;

      expect(refusal.code).toBe('23505');
      expect(refusal.constraint).toBe('tenants_slug_key');

      const remaining = await client.query('SELECT count(*) AS total FROM tenants');
      expect(Number(remaining.rows[0]?.['total'])).toBe(1);
    });
  });

  describe('the provenance', () => {
    it('records this increment’s migrations with their checksums', async () => {
      const client = await migratedDatabase('meterline_it_sch_04_a');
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
      const client = await migratedDatabase('meterline_it_sch_04_b');
      const runner = new MigrationRunner(client, readMigrations(MIGRATIONS));
      const expected = readMigrations(MIGRATIONS).map((migration) => migration.version);

      const outcome = await runner.apply();

      expect(outcome.applied).toEqual([]);
      expect(outcome.alreadyApplied).toEqual(expected);
    });
  });
});
