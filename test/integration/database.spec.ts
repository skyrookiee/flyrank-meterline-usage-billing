import { DatabaseClient, DatabaseClosedError } from '../../src/database/database-client';
import { WideIntegerOutOfRange } from '../../src/database/exact-integer';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                                     
              
  
                                                                                         
                                                                              
   

const PROOF_TABLE = 'meterline_db_proof';
const MAXIMUM_CONNECTIONS = 4;

describe('the pooled database client', () => {
  let database: TestDatabase;
  let client: DatabaseClient;

  beforeAll(async () => {
    database = startTestDatabase(await reserveFreePort());
    client = new DatabaseClient({
      url: database.url,
      maxConnections: MAXIMUM_CONNECTIONS,
      statementTimeoutMs: 15_000,
    });

    await client.query(
      `CREATE TABLE ${PROOF_TABLE} (id integer PRIMARY KEY, cost bigint NOT NULL)`,
    );
  }, 600_000);

  afterAll(async () => {
    await client.close().catch(() => undefined);
    database?.stop();
  });

  it('answers with rows keyed by column name', async () => {
    const result = await client.query('SELECT $1::integer AS first, $2::text AS second', [
      1,
      'two',
    ]);

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toEqual({ first: 1, second: 'two' });
  });

  it('reads a 64-bit integer as an exact number', async () => {
    await client.query(`INSERT INTO ${PROOF_TABLE} (id, cost) VALUES ($1, $2)`, [1, 1]);
    await client.query(`INSERT INTO ${PROOF_TABLE} (id, cost) VALUES ($1, $2)`, [
      2,
      Number.MAX_SAFE_INTEGER,
    ]);

    const result = await client.query(`SELECT cost FROM ${PROOF_TABLE} ORDER BY id`);

    expect(result.rows.map((row) => row['cost'])).toEqual([1, Number.MAX_SAFE_INTEGER]);
    for (const row of result.rows) {
      expect(typeof row['cost']).toBe('number');
      expect(Number.isSafeInteger(row['cost'] as number)).toBe(true);
    }
  });

  it('refuses a value beyond the safe integer bound instead of rounding it', async () => {
    await expect(
      client.query('SELECT $1::bigint AS cost', ['9007199254740993']),
    ).rejects.toBeInstanceOf(WideIntegerOutOfRange);
  });

  it('rolls a failed unit of work back and leaves the pool usable', async () => {
    await expect(
      client.transaction(async (tx) => {
        await tx.query(`INSERT INTO ${PROOF_TABLE} (id, cost) VALUES ($1, $2)`, [10, 100]);
        await tx.query(`INSERT INTO ${PROOF_TABLE} (id, cost) VALUES ($1, $2)`, [10, 200]);
      }),
    ).rejects.toThrow();

    const after = await client.query(
      `SELECT count(*) AS rows FROM ${PROOF_TABLE} WHERE id = $1`,
      [10],
    );
    expect(after.rows[0]?.['rows']).toBe(0);

                                                                  
    await client.transaction(async (tx) => {
      await tx.query(`INSERT INTO ${PROOF_TABLE} (id, cost) VALUES ($1, $2)`, [11, 300]);
    });
    const written = await client.query(`SELECT cost FROM ${PROOF_TABLE} WHERE id = $1`, [11]);
    expect(written.rows[0]?.['cost']).toBe(300);
  });

  it('joins a nested unit of work to the enclosing one', async () => {
    await expect(
      client.transaction(async (outer) => {
        await outer.query(`INSERT INTO ${PROOF_TABLE} (id, cost) VALUES ($1, $2)`, [20, 100]);
        await outer.transaction(async (inner) => {
          await inner.query(`INSERT INTO ${PROOF_TABLE} (id, cost) VALUES ($1, $2)`, [21, 200]);
        });
        throw new Error('the enclosing unit of work fails');
      }),
    ).rejects.toThrow('the enclosing unit of work fails');

    const after = await client.query(
      `SELECT count(*) AS rows FROM ${PROOF_TABLE} WHERE id IN ($1, $2)`,
      [20, 21],
    );
    expect(after.rows[0]?.['rows']).toBe(0);
  });

  it('keeps the number of connections within the configured maximum', async () => {
    await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        client.query('SELECT $1::integer AS value', [index]),
      ),
    );

    const connections = await client.query(
      `SELECT count(*) AS total FROM pg_stat_activity
       WHERE datname = current_database() AND backend_type = 'client backend'`,
    );

    expect(Number(connections.rows[0]?.['total'])).toBeGreaterThan(0);
    expect(Number(connections.rows[0]?.['total'])).toBeLessThanOrEqual(MAXIMUM_CONNECTIONS);
  });

  it('refuses work once the pool is closed', async () => {
    const closing = new DatabaseClient({
      url: database.url,
      maxConnections: 2,
      statementTimeoutMs: 15_000,
    });
    await closing.query('SELECT 1 AS value');
    await closing.close();

    await expect(closing.query('SELECT 1 AS value')).rejects.toBeInstanceOf(DatabaseClosedError);
    await expect(closing.query('SELECT 1 AS value')).rejects.toThrow(/closed/i);
  });
});
