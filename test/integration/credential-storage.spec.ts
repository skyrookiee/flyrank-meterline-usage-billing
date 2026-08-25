import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { PasswordHasher } from '../../src/identity/password-hasher';
import type { HashCost } from '../../src/identity/password-hasher';
import { captureLogLines } from '../helpers/log-capture';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                           
  
                                                                                             
                                                                                             
                                                               
   

const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');

const COST: HashCost = { memoryKib: 19456, iterations: 2, parallelism: 1 };
const PASSWORD = 'correct horse battery staple';

const PHC_PATTERN = /^\$argon2id\$v=19\$m=19456,p=1,t=2\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/;

describe('the stored credential', () => {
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

  async function insertTenant(client: DatabaseClient): Promise<string> {
    const answer = await client.query(
      'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
      ['Acme Instruments', 'acme'],
    );
    return String(answer.rows[0]?.['id']);
  }

  async function insertUser(
    client: DatabaseClient,
    tenantId: string,
    email: string,
    stored: string,
  ): Promise<string> {
    const answer = await client.query(
      'INSERT INTO users (tenant_id, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
      [tenantId, email, stored],
    );
    return String(answer.rows[0]?.['id']);
  }

  it('IT-IDN-01 stores a PHC-formatted Argon2id credential and holds no plaintext in the row', async () => {
    const client = await migratedDatabase('meterline_it_db_21_a');
    const hasher = new PasswordHasher(COST);
    const tenantId = await insertTenant(client);

    const capture = captureLogLines();
    let stored: string;
    try {
      stored = await hasher.hash(PASSWORD);
      await insertUser(client, tenantId, 'owner@acme.test', stored);
    } finally {
      capture.restore();
    }

    const row = await client.query('SELECT * FROM users WHERE tenant_id = $1', [tenantId]);
    const values = row.rows[0] as Record<string, unknown>;

    console.log('the stored credential', values['password_hash']);

    expect(String(values['password_hash'])).toMatch(PHC_PATTERN);
    expect(String(values['password_hash'])).not.toContain(PASSWORD);
                                                                                     
    for (const value of Object.values(values)) {
      expect(String(value)).not.toContain(PASSWORD);
    }
                                                                                         
    for (const line of capture.lines) {
      expect(line).not.toContain(PASSWORD);
    }

    await client.close();
  });

  it('holds a different stored credential for two users with the same password', async () => {
    const client = await migratedDatabase('meterline_it_db_21_b');
    const hasher = new PasswordHasher(COST);
    const tenantId = await insertTenant(client);

    const first = await hasher.hash(PASSWORD);
    const second = await hasher.hash(PASSWORD);
    await insertUser(client, tenantId, 'first@acme.test', first);
    await insertUser(client, tenantId, 'second@acme.test', second);

    const row = await client.query(
      'SELECT password_hash FROM users WHERE tenant_id = $1 ORDER BY email',
      [tenantId],
    );

    expect(row.rows).toHaveLength(2);
    expect(row.rows[0]?.['password_hash']).not.toBe(row.rows[1]?.['password_hash']);
    expect(String(row.rows[0]?.['password_hash'])).toMatch(PHC_PATTERN);
    expect(String(row.rows[1]?.['password_hash'])).toMatch(PHC_PATTERN);

    await client.close();
  });

  it('verifies a credential read back from the store against the password it was made from', async () => {
    const client = await migratedDatabase('meterline_it_db_21_c');
    const hasher = new PasswordHasher(COST);
    const tenantId = await insertTenant(client);

    const stored = await hasher.hash(PASSWORD);
    await insertUser(client, tenantId, 'owner@acme.test', stored);

    const row = await client.query('SELECT password_hash FROM users WHERE tenant_id = $1', [
      tenantId,
    ]);
    const readBack = String(row.rows[0]?.['password_hash']);

    await expect(hasher.verify(readBack, PASSWORD)).resolves.toBe(true);
    await expect(hasher.verify(readBack, 'a-different-password')).resolves.toBe(false);

    await client.close();
  });

  it('refuses a credential that is blank, because the column says it must not be', async () => {
    const client = await migratedDatabase('meterline_it_db_21_d');
    const tenantId = await insertTenant(client);

    await expect(insertUser(client, tenantId, 'owner@acme.test', '')).rejects.toThrow(
      /users_password_hash_not_blank/,
    );

    await client.close();
  });
});
