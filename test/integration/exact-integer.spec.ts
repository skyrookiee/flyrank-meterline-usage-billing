import { DatabaseClient } from '../../src/database/database-client';
import {
  MAX_EXACT_INTEGER,
  WideIntegerOutOfRange,
  WrongColumnType,
  readAmount,
} from '../../src/database/exact-integer';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                          
  
                                                                                            
                                                                                
   

const PROOF_TABLE = 'meterline_exact_proof';
const OTHER_TYPES_TABLE = 'meterline_exact_proof_types';

describe('a wide integer column', () => {
  let database: TestDatabase;
  let client: DatabaseClient;

  beforeAll(async () => {
    database = startTestDatabase();
    client = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 15_000,
    });

    await client.query(
      `CREATE TABLE ${PROOF_TABLE} (id integer PRIMARY KEY, cost bigint NOT NULL)`,
    );
    await client.query(
      `CREATE TABLE ${OTHER_TYPES_TABLE} (
         id integer PRIMARY KEY,
         amount numeric(12,2) NOT NULL,
         flag boolean NOT NULL,
         moment timestamptz NOT NULL
       )`,
    );
  }, 600_000);

  afterAll(async () => {
    await client.close().catch(() => undefined);
    database?.stop();
  });

  it('carries a value of one nano-USD across unchanged', async () => {
    await client.query(`INSERT INTO ${PROOF_TABLE} (id, cost) VALUES ($1, $2)`, [1, 1]);

    const result = await client.query(`SELECT cost FROM ${PROOF_TABLE} WHERE id = $1`, [1]);

    const value = result.rows[0]?.['cost'];
    expect(value).toBe(1);
    expect(typeof value).toBe('number');
    expect(Number.isSafeInteger(value)).toBe(true);
    console.log(`the round trip: written 1, read ${String(value)}`);
  });

  it('carries the largest exactly representable integer across unchanged', async () => {
    await client.query(`INSERT INTO ${PROOF_TABLE} (id, cost) VALUES ($1, $2)`, [
      2,
      MAX_EXACT_INTEGER,
    ]);

    const result = await client.query(`SELECT cost FROM ${PROOF_TABLE} WHERE id = $1`, [2]);

    expect(result.rows[0]?.['cost']).toBe(MAX_EXACT_INTEGER);
  });

  it('refuses a value beyond the bound and leaves the stored row unchanged', async () => {
    const beyond = String(MAX_EXACT_INTEGER + 1);
    await client.query(`INSERT INTO ${PROOF_TABLE} (id, cost) VALUES ($1, $2)`, [3, beyond]);

    let raised: Error | undefined;
    try {
      await client.query(`SELECT cost FROM ${PROOF_TABLE} WHERE id = $1`, [3]);
    } catch (error) {
      raised = error as Error;
    }
    expect(raised).toBeInstanceOf(WideIntegerOutOfRange);
    console.log(`the refusal: ${raised?.name}: ${raised?.message}`);

    const stored = await client.query(
      `SELECT cost::text AS cost FROM ${PROOF_TABLE} WHERE id = $1`,
      [3],
    );
    expect(stored.rows[0]?.['cost']).toBe(beyond);
  });

  it('refuses a column that is not a wide integer, and does not coerce it', async () => {
    await client.query(
      `INSERT INTO ${OTHER_TYPES_TABLE} (id, amount, flag, moment)
       VALUES ($1, $2, $3, $4)`,
      [1, '12.50', true, '2026-01-01T00:00:00.000Z'],
    );

    const result = await client.query(
      `SELECT amount, flag, moment FROM ${OTHER_TYPES_TABLE} WHERE id = $1`,
      [1],
    );
    const row = result.rows[0] ?? {};

    expect(() => readAmount(row, 'amount', 'never negative')).toThrow(WrongColumnType);
    expect(() => readAmount(row, 'flag', 'never negative')).toThrow(WrongColumnType);
    expect(() => readAmount(row, 'moment', 'never negative')).toThrow(WrongColumnType);
    expect(row['amount']).toBe('12.50');
  });

  it('refuses the database own sum of a wide integer column, which is not a wide integer', async () => {
    const result = await client.query(`SELECT sum(cost) AS total FROM ${PROOF_TABLE}`);

                                                                                            
                                                               
    expect(typeof result.rows[0]?.['total']).toBe('string');
    expect(() => readAmount(result.rows[0] ?? {}, 'total', 'never negative')).toThrow(
      WrongColumnType,
    );
  });

  it('keeps an accumulation of exact values exact', async () => {
    await client.query(
      `INSERT INTO ${PROOF_TABLE} (id, cost)
       SELECT n, 30 FROM generate_series(100000, 199999) AS n`,
    );

    const result = await client.query(
      `SELECT cost FROM ${PROOF_TABLE} WHERE id BETWEEN 100000 AND 199999 ORDER BY id`,
    );

    expect(result.rows).toHaveLength(100_000);

    let total = 0;
    for (const row of result.rows) {
      const value = row['cost'];
      expect(Number.isSafeInteger(value)).toBe(true);
      total += value as number;
    }

    expect(total).toBe(3_000_000);
    console.log(`the accumulation: 100000 costs of 30 nano-USD total ${total} nano-USD`);
  });
});
