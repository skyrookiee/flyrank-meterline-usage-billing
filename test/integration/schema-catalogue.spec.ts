   
                                  
  
                                                                                      
                                                                                
   

import { TENANTS_COLUMNS, USERS_COLUMNS } from './schema-fixtures';
import { startSchemaFixture, stopSchemaFixture, migratedDatabase } from './schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
});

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
