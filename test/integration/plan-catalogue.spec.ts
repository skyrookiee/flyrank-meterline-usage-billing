import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { readExactInteger } from '../../src/database/exact-integer';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                               
  
                                                                                                
                                                                                                 
                                                                                                 
                                                                                         
                                    
   

const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');
const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

const OUTPUT_CEILING_TOKENS = 4000;

                                                                 
const CATALOGUE = [
  {
    code: 'free',
    name: 'Free',
    monthly_api_call_limit: 1000,
    monthly_ai_token_limit: 100000,
    monthly_cost_budget_nano: 500000000,
    api_call_price_nano: 2000000,
    input_token_price_nano: 300,
    cached_input_token_price_nano: 30,
    output_token_price_nano: 1500,
    pricing_version: 'v1',
    is_active: true,
  },
  {
    code: 'pro',
    name: 'Pro',
    monthly_api_call_limit: 50000,
    monthly_ai_token_limit: 5000000,
    monthly_cost_budget_nano: 2000000000,
    api_call_price_nano: 1000000,
    input_token_price_nano: 300,
    cached_input_token_price_nano: 30,
    output_token_price_nano: 1500,
    pricing_version: 'v1',
    is_active: true,
  },
] as const;

interface Plan {
  readonly code: string;
  readonly name: string;
  readonly monthly_api_call_limit: number;
  readonly monthly_ai_token_limit: number;
  readonly monthly_cost_budget_nano: number;
  readonly api_call_price_nano: number;
  readonly input_token_price_nano: number;
  readonly cached_input_token_price_nano: number;
  readonly output_token_price_nano: number;
  readonly pricing_version: string;
  readonly is_active: boolean;
}

interface Refusal {
  readonly code: string;
  readonly constraint: string | undefined;
  readonly message: string;
}

describe('the seeded plan catalogue', () => {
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

                                                                     
  async function readCatalogue(client: DatabaseClient): Promise<Plan[]> {
    const answer = await client.query(
      `SELECT code, name, monthly_api_call_limit, monthly_ai_token_limit,
              monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano,
              cached_input_token_price_nano, output_token_price_nano, pricing_version, is_active
       FROM plans ORDER BY code`,
    );
    return answer.rows as unknown as Plan[];
  }

  it('IT-SCH-04 holds exactly the two published plans, with every value as an integer', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_a');

    const catalogue = await readCatalogue(client);

    expect(catalogue).toEqual(CATALOGUE.map((plan) => ({ ...plan })));

    for (const plan of catalogue) {
      for (const value of Object.values(plan)) {
        if (typeof value === 'number') {
          expect(Number.isInteger(value)).toBe(true);
        }
      }
    }

                                                                                              
    const stamped = await client.query('SELECT created_at FROM plans ORDER BY code');
    expect(stamped.rows).toHaveLength(2);
    for (const row of stamped.rows) {
      expect(row['created_at']).toBeInstanceOf(Date);
    }

    await client.close();
  });

  it('seeds no column that could hold a decimal', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_b');

    const columns = await client.query(
      `SELECT column_name, data_type FROM information_schema.columns
       WHERE table_name = 'plans' ORDER BY column_name`,
    );

    const money = columns.rows.filter((row) =>
      /limit|budget|price/.test(String(row['column_name'])),
    );
    expect(money.length).toBeGreaterThan(0);
    for (const column of money) {
      expect(['integer', 'bigint']).toContain(String(column['data_type']));
    }

    await client.close();
  });

  it('seeds rows that satisfy the plan constraints', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_c');

    const catalogue = await readCatalogue(client);

    for (const plan of catalogue) {
      expect(plan.monthly_api_call_limit).toBeGreaterThan(0);
      expect(plan.monthly_ai_token_limit).toBeGreaterThan(0);
      expect(plan.monthly_cost_budget_nano).toBeGreaterThanOrEqual(0);
      expect(plan.api_call_price_nano).toBeGreaterThanOrEqual(0);
      expect(plan.input_token_price_nano).toBeGreaterThanOrEqual(0);
      expect(plan.cached_input_token_price_nano).toBeGreaterThanOrEqual(0);
      expect(plan.output_token_price_nano).toBeGreaterThanOrEqual(0);
      expect(plan.cached_input_token_price_nano).toBeLessThan(plan.input_token_price_nano);
      expect(plan.pricing_version).toBe('v1');
    }

    await client.close();
  });

  it('refuses a duplicate plan code and leaves the catalogue unchanged', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_d');

    const refusal = await refuses(
      client,
      `INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit,
                          monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano,
                          cached_input_token_price_nano, output_token_price_nano, pricing_version)
       VALUES ('free', 'Free Again', 1000, 100000, 500000000, 2000000, 300, 30, 1500, 'v1')`,
    );

    expect(refusal.code).toBe('23505');
    expect(refusal.constraint).toBe('plans_pkey');
    expect(await readCatalogue(client)).toEqual(CATALOGUE.map((plan) => ({ ...plan })));

    await client.close();
  });

  it('refuses a plan whose cached price is not below its fresh price', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_e');

    const refusal = await refuses(
      client,
      `INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit,
                          monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano,
                          cached_input_token_price_nano, output_token_price_nano, pricing_version)
       VALUES ('wrong', 'Wrong', 1000, 100000, 500000000, 2000000, 300, 300, 1500, 'v1')`,
    );

    expect(refusal.code).toBe('23514');
    expect(refusal.constraint).toBe('plans_cached_cheaper_than_fresh');
    expect(await readCatalogue(client)).toEqual(CATALOGUE.map((plan) => ({ ...plan })));

    await client.close();
  });

  it('refuses a budget written as a decimal rather than as an integer count of nano-USD', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_f');

    const refusal = await refuses(
      client,
      `INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit,
                          monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano,
                          cached_input_token_price_nano, output_token_price_nano, pricing_version)
       VALUES ('decimal', 'Decimal', 1000, 100000, '500000000.5', 2000000, 300, 30, 1500, 'v1')`,
    );

    expect(refusal.code).toBe('22P02');
    expect(refusal.message).toMatch(/bigint/i);

                                                                                         
    expect(() => readExactInteger('500000000.5', 'monthly_cost_budget_nano')).toThrow(
      /not a number/i,
    );

    const catalogue = await readCatalogue(client);
    expect(catalogue).toEqual(CATALOGUE.map((plan) => ({ ...plan })));
    expect(catalogue[0]?.monthly_cost_budget_nano).toBe(500000000);

    await client.close();
  });

  it('applies nothing on a second run and writes no row', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_g');
    const runner = new MigrationRunner(client, readMigrations(MIGRATIONS));
    const before = await client.query('SELECT version, applied_at FROM schema_migrations');

    const outcome = await runner.apply();

    expect(outcome.applied).toEqual([]);
    expect(outcome.alreadyApplied).toContain('0005_seed_plan_catalogue');
    const after = await client.query('SELECT version, applied_at FROM schema_migrations');
    expect(after.rows).toEqual(before.rows);
    expect(await readCatalogue(client)).toHaveLength(2);

    await client.close();
  });

  it('records the catalogue migration with its checksum', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_h');

    const recorded = await client.query(
      `SELECT version, checksum FROM schema_migrations WHERE version = '0005_seed_plan_catalogue'`,
    );

    expect(recorded.rows).toHaveLength(1);
    expect(recorded.rows[0]?.['checksum']).toMatch(/^[0-9a-f]{64}$/);

    await client.close();
  });

  it('holds no statement in the application that writes to the plan table', () => {
    const writers = sourceFiles(SOURCE_ROOT).filter((file) =>
      /\b(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM|MERGE\s+INTO)\s+(?:"public"\.)?"?plans"?\b/i.test(
        readFileSync(file, 'utf8'),
      ),
    );

    expect(writers.map(nameOf)).toEqual([]);
  });

  it('binds the two AI-token ceilings in the order the seeded numbers produce', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_i');

    const catalogue = await readCatalogue(client);
    const free = catalogue.find((plan) => plan.code === 'free');
    const pro = catalogue.find((plan) => plan.code === 'pro');

                                                                                           
                                                                                       
    const reservedFree = (free?.output_token_price_nano ?? 0) * OUTPUT_CEILING_TOKENS;
    const reservedPro = (pro?.output_token_price_nano ?? 0) * OUTPUT_CEILING_TOKENS;
    expect(reservedFree).toBe(6000000);
    expect(reservedPro).toBe(6000000);
    expect(reservedFree).not.toBe(reservedFree + (free?.api_call_price_nano ?? 0));

    const freeByTokens = Math.floor((free?.monthly_ai_token_limit ?? 0) / OUTPUT_CEILING_TOKENS);
    const freeByBudget = Math.floor((free?.monthly_cost_budget_nano ?? 0) / reservedFree);
    expect(freeByTokens).toBe(25);
    expect(freeByBudget).toBe(83);
    expect(freeByTokens).toBeLessThan(freeByBudget);

    const proByTokens = Math.floor((pro?.monthly_ai_token_limit ?? 0) / OUTPUT_CEILING_TOKENS);
    const proByBudget = Math.floor((pro?.monthly_cost_budget_nano ?? 0) / reservedPro);
    expect(proByTokens).toBe(1250);
    expect(proByBudget).toBe(333);
    expect(proByBudget).toBeLessThan(proByTokens);

    await client.close();
  });
});

function sourceFiles(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      found.push(...sourceFiles(path));
    } else if (entry.endsWith('.ts')) {
      found.push(path);
    }
  }
  return found;
}

function nameOf(file: string): string {
  return relative(SOURCE_ROOT, file).split(sep).join('/');
}
