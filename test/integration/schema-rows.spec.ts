   
                                  
  
                                                                                      
                                                                                
   

import {
  startSchemaFixture,
  stopSchemaFixture,
  migratedDatabase,
  insertTenant,
} from './schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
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
