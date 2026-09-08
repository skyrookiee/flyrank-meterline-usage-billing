   
                                  
  
                                                                                      
                                                                                
   

import { DatabaseClient } from '../../src/database/database-client';
import {
  startSchemaFixture,
  stopSchemaFixture,
  wait,
  urlOf,
  migratedDatabase,
  refuses,
  insertTenant,
  clients,
} from './schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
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

    await client.query('INSERT INTO users (tenant_id, email, password_hash) VALUES ($1, $2, $3)', [
      tenant,
      'owner@example.test',
      'argon2id$hash',
    ]);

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
    await client.query('INSERT INTO users (tenant_id, email, password_hash) VALUES ($1, $2, $3)', [
      tenant,
      'owner@example.test',
      'argon2id$hash',
    ]);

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
