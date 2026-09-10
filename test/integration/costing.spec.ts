import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { WideIntegerOutOfRange } from '../../src/database/exact-integer';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { DatabaseClient } from '../../src/database/database-client';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import type { PlanTerms } from '../../src/costing/plan-catalogue';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                            
  
                                                                                                
                                                                                               
                                                                                              
                                                                                             
                                                    
   

const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');
const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

                                                                 
const FREE: PlanTerms = {
  code: 'free',
  name: 'Free',
  apiCallLimit: 1000,
  aiTokenLimit: 100000,
  costBudgetNano: 500000000,
  prices: {
    apiCall: 2000000,
    freshInputToken: 300,
    cachedInputToken: 30,
    outputToken: 1500,
    version: 'v1',
  },
  overagePriceNano: null,
  overagePrices: {},
  isActive: true,
};

const PRO: PlanTerms = {
  code: 'pro',
  name: 'Pro',
  apiCallLimit: 50000,
  aiTokenLimit: 5000000,
  costBudgetNano: 2000000000,
  prices: {
    apiCall: 1000000,
    freshInputToken: 300,
    cachedInputToken: 30,
    outputToken: 1500,
    version: 'v1',
  },
  overagePriceNano: null,
  overagePrices: {},
  isActive: true,
};

                                                                                                    
const LARGER_BUDGET_NANO = 10_000_000_000;

                                                                                    
const WIDE_BUDGET_NANO = '9007199254740993';

describe('the cost engine against the real store', () => {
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

  it('IT-CST-01 reads every monetary column as an exact integer, and refuses what it cannot hold', async () => {
    const client = await migratedDatabase('meterline_it_cst_01_a');
    const catalogue = new PlanCatalogue(new ReadLayer(client));

    const plans = await catalogue.all();
    expect(plans).toHaveLength(2);

    for (const plan of plans) {
      for (const amount of [
        plan.apiCallLimit,
        plan.aiTokenLimit,
        plan.costBudgetNano,
        plan.prices.apiCall,
        plan.prices.freshInputToken,
        plan.prices.cachedInputToken,
        plan.prices.outputToken,
      ]) {
                                                                                               
                                                                                        
        expect(typeof amount).toBe('number');
        expect(Number.isSafeInteger(amount)).toBe(true);
      }
    }

                                                                                
    const pro = plans.find((plan) => plan.code === 'pro');
    expect(pro?.costBudgetNano).toBe(2000000000);
    expect(Number.isSafeInteger(pro?.costBudgetNano ?? 0)).toBe(true);

                                                                                        
                                                              
    await client.query(
      `INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit,
                          monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano,
                          cached_input_token_price_nano, output_token_price_nano, pricing_version)
       VALUES ('larger', 'Larger', 1000, 100000, $1, 2000000, 300, 30, 1500, 'v1')`,
      [LARGER_BUDGET_NANO],
    );

    const larger = (await catalogue.all()).find((plan) => plan.code === 'larger');
    expect(larger?.costBudgetNano).toBe(LARGER_BUDGET_NANO);
    expect(larger?.costBudgetNano).toBe(10000000000);

                                                                                            
                                                                                         
    await client.query(
      `INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit,
                          monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano,
                          cached_input_token_price_nano, output_token_price_nano, pricing_version)
       VALUES ('wide', 'Wide', 1000, 100000, $1, 2000000, 300, 30, 1500, 'v1')`,
      [WIDE_BUDGET_NANO],
    );

    const stored = await client.query(
      'SELECT monthly_cost_budget_nano::text AS budget FROM plans WHERE code = $1',
      ['wide'],
    );
    expect(stored.rows[0]?.['budget']).toBe(WIDE_BUDGET_NANO);

    await expect(catalogue.all()).rejects.toThrow(WideIntegerOutOfRange);
  }, 120_000);

  it('IT-CST-02 reads the seeded catalogue field by field, and nothing in the service edits it', async () => {
    const client = await migratedDatabase('meterline_it_cst_02_a');

    const plans = await new PlanCatalogue(new ReadLayer(client)).all();

    expect(plans.map((plan) => plan.code)).toEqual(['free', 'pro']);

    const free = plans[0];
    expect(free?.code).toBe('free');
    expect(free?.name).toBe('Free');
    expect(free?.apiCallLimit).toBe(1000);
    expect(free?.aiTokenLimit).toBe(100000);
    expect(free?.costBudgetNano).toBe(500000000);
    expect(free?.prices.apiCall).toBe(2000000);
    expect(free?.prices.freshInputToken).toBe(300);
    expect(free?.prices.cachedInputToken).toBe(30);
    expect(free?.prices.outputToken).toBe(1500);
    expect(free?.prices.version).toBe('v1');
    expect(free?.isActive).toBe(true);

    const pro = plans[1];
    expect(pro?.code).toBe('pro');
    expect(pro?.name).toBe('Pro');
    expect(pro?.apiCallLimit).toBe(50000);
    expect(pro?.aiTokenLimit).toBe(5000000);
    expect(pro?.costBudgetNano).toBe(2000000000);
    expect(pro?.prices.apiCall).toBe(1000000);
    expect(pro?.prices.freshInputToken).toBe(300);
    expect(pro?.prices.cachedInputToken).toBe(30);
    expect(pro?.prices.outputToken).toBe(1500);
    expect(pro?.prices.version).toBe('v1');
    expect(pro?.isActive).toBe(true);

    expect(plans).toEqual([FREE, PRO]);

                                                                                             
                                                 
    const writers = sourceFiles(SOURCE_ROOT).filter((file) =>
      /\b(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM|MERGE\s+INTO)\s+(?:"public"\.)?"?plans"?\b/i.test(
        readFileSync(file, 'utf8'),
      ),
    );

    expect(writers.map(nameOf)).toEqual([]);
  }, 120_000);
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
