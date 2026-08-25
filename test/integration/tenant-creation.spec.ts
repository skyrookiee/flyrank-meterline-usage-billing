import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ServiceError } from '../../src/errors/service-error';
import { deriveTenantIdentifier } from '../../src/identity/tenant-identifier';
import { TenantCreator } from '../../src/identity/tenant-creation';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                         
  
                                                                                            
                                                                                     
                                                
   

const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');

   
                                                                 
  
                                                                                        
                                                                                      
   
async function refusalOf(work: Promise<unknown>): Promise<ServiceError> {
  const raised = await work.then(
    () => undefined,
    (error: unknown) => error,
  );

  expect(raised).toBeInstanceOf(ServiceError);
  return raised as ServiceError;
}

describe('the tenant creation', () => {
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

                                                                         
  async function migratedDatabase(name: string): Promise<DatabaseClient> {
    await admin.query(`CREATE DATABASE ${name}`);
    const client = new DatabaseClient({
      url: database.url.replace(/\/[^/]*$/, `/${name}`),
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    clients.push(client);
    await new MigrationRunner(client, readMigrations(MIGRATIONS)).apply();
    return client;
  }

  it('IT-IDN-02 creates one tenant with the derived identifier, the trimmed name and the active status', async () => {
    const client = await migratedDatabase('meterline_it_db_22_a');
    const creator = new TenantCreator(client);

    const tenant = await creator.create('  Ada   Analytics, Ltd.  ');

    console.log('the created tenant', tenant);

    expect(tenant.slug).toBe('ada-analytics-ltd');
    expect(tenant.name).toBe('Ada   Analytics, Ltd.');
    expect(tenant.status).toBe('active');
    expect(tenant.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

    const row = await client.query('SELECT name, slug, status FROM tenants WHERE id = $1', [
      tenant.id,
    ]);

    expect(row.rows[0]?.['name']).toBe('Ada   Analytics, Ltd.');
    expect(row.rows[0]?.['slug']).toBe('ada-analytics-ltd');
    expect(row.rows[0]?.['status']).toBe('active');

    await client.close();
  });

  it('extends a taken identifier by a numeric suffix', async () => {
    const client = await migratedDatabase('meterline_it_db_22_b');
    const creator = new TenantCreator(client);

    const first = await creator.create('Ada Analytics');
    const second = await creator.create('Ada Analytics');
    const third = await creator.create('Ada Analytics');

    console.log('the identifiers', [first.slug, second.slug, third.slug]);

    expect(first.slug).toBe('ada-analytics');
    expect(second.slug).toBe('ada-analytics-2');
    expect(third.slug).toBe('ada-analytics-3');

    const rows = await client.query('SELECT slug FROM tenants ORDER BY slug');

    expect(rows.rows).toHaveLength(3);
    expect(rows.rows.map((row) => row['slug'])).toEqual([
      'ada-analytics',
      'ada-analytics-2',
      'ada-analytics-3',
    ]);

    await client.close();
  });

  it('refuses a direct write of a duplicate identifier, so the uniqueness is the store’s own', async () => {
    const client = await migratedDatabase('meterline_it_db_22_c');
    const creator = new TenantCreator(client);

    await creator.create('Ada Analytics');

    await expect(
      client.query('INSERT INTO tenants (name, slug) VALUES ($1, $2)', [
        'Another name',
        'ada-analytics',
      ]),
    ).rejects.toThrow(/tenants_slug_key/);

    await client.close();
  });

  it('refuses a display name outside the length range and writes nothing', async () => {
    const client = await migratedDatabase('meterline_it_db_22_d');
    const creator = new TenantCreator(client);

    const short = await refusalOf(creator.create('a'));
    const long = await refusalOf(creator.create('a'.repeat(121)));

    expect(short.code).toBe('VALIDATION_ERROR');
    expect(short.details?.fields?.[0]?.field).toBe('tenantName');
    expect(short.details?.fields?.[0]?.reason).toMatch(/between 2 and 120 characters/i);
    expect(long.details?.fields?.[0]?.reason).toMatch(/between 2 and 120 characters/i);

    const rows = await client.query('SELECT count(*)::int AS total FROM tenants');

    expect(rows.rows[0]?.['total']).toBe(0);

    await client.close();
  });

  it('refuses a display name with no usable character and writes nothing', async () => {
    const client = await migratedDatabase('meterline_it_db_22_e');
    const creator = new TenantCreator(client);

    const refusal = await refusalOf(creator.create('!!! ???'));

    expect(refusal.code).toBe('VALIDATION_ERROR');
    expect(refusal.details?.fields?.[0]?.reason).toMatch(/letter or digit/i);

    const rows = await client.query('SELECT count(*)::int AS total FROM tenants');

    expect(rows.rows[0]?.['total']).toBe(0);

    await client.close();
  });

  it('derives the same identifier again from the stored name', async () => {
    const client = await migratedDatabase('meterline_it_db_22_f');
    const creator = new TenantCreator(client);

    const tenant = await creator.create('  Ada   Analytics, Ltd.  ');

    const row = await client.query('SELECT name FROM tenants WHERE id = $1', [tenant.id]);
    const storedName = String(row.rows[0]?.['name']);

    expect(deriveTenantIdentifier(storedName)).toBe(tenant.slug);

    await client.close();
  });
});
