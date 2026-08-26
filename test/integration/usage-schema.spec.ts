import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                                      
  
                                                                                           
                                                                                            
                                                                                              
                                                                       
   

const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');

const PLAN_CHANGES_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'plan_from', type: 'text', nullable: 'NO', default: null },
  { name: 'plan_to', type: 'text', nullable: 'NO', default: null },
  { name: 'effective_at', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'period_start', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'period_end', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'recorded_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
];

const PLANS_COLUMNS = [
  { name: 'code', type: 'text', nullable: 'NO', default: null },
  { name: 'name', type: 'text', nullable: 'NO', default: null },
  { name: 'monthly_api_call_limit', type: 'int4', nullable: 'NO', default: null },
  { name: 'monthly_ai_token_limit', type: 'int8', nullable: 'NO', default: null },
  { name: 'monthly_cost_budget_nano', type: 'int8', nullable: 'NO', default: null },
  { name: 'api_call_price_nano', type: 'int4', nullable: 'NO', default: null },
  { name: 'input_token_price_nano', type: 'int4', nullable: 'NO', default: null },
  { name: 'cached_input_token_price_nano', type: 'int4', nullable: 'NO', default: null },
  { name: 'output_token_price_nano', type: 'int4', nullable: 'NO', default: null },
  { name: 'pricing_version', type: 'text', nullable: 'NO', default: null },
  { name: 'is_active', type: 'bool', nullable: 'NO', default: 'true' },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'overage_price_nano', type: 'int8', nullable: 'YES', default: null },
];

const SUBSCRIPTIONS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'plan_code', type: 'text', nullable: 'NO', default: null },
  { name: 'status', type: 'subscription_status', nullable: 'NO', default: 'active' },
  { name: 'provider', type: 'text', nullable: 'NO', default: 'stripe' },
  { name: 'provider_customer_id', type: 'text', nullable: 'YES', default: null },
  { name: 'provider_subscription_id', type: 'text', nullable: 'YES', default: null },
  { name: 'current_period_start', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'current_period_end', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'cancel_at_period_end', type: 'bool', nullable: 'NO', default: 'false' },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'updated_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
];

const USAGE_EVENTS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'idempotency_key', type: 'text', nullable: 'NO', default: null },
  { name: 'request_fingerprint', type: 'text', nullable: 'NO', default: null },
  { name: 'usage_dimension', type: 'usage_dimension', nullable: 'NO', default: null },
  { name: 'usage_type', type: 'usage_type', nullable: 'NO', default: null },
  { name: 'quantity', type: 'int8', nullable: 'NO', default: null },
  { name: 'cost_nano', type: 'int8', nullable: 'NO', default: null },
  { name: 'period_start', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'period_end', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'usage_detail', type: 'jsonb', nullable: 'YES', default: null },
  { name: 'response_snapshot', type: 'jsonb', nullable: 'NO', default: null },
  { name: 'provider', type: 'text', nullable: 'NO', default: null },
  { name: 'provider_request_id', type: 'text', nullable: 'YES', default: null },
  { name: 'pricing_version', type: 'text', nullable: 'NO', default: null },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
];

const USAGE_ROLLUPS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'period_start', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'period_end', type: 'timestamptz', nullable: 'NO', default: null },
  { name: 'usage_dimension', type: 'usage_dimension', nullable: 'NO', default: null },
  { name: 'quantity', type: 'int8', nullable: 'NO', default: null },
  { name: 'cost_nano', type: 'int8', nullable: 'NO', default: null },
  { name: 'computed_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
];

interface Refusal {
  readonly code: string;
  readonly constraint: string | undefined;
  readonly message: string;
}

                                                      
const FREE_PLAN = {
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
};

const PERIOD_START = '2026-01-01T00:00:00.000Z';
const PERIOD_END = '2026-02-01T00:00:00.000Z';

                                                               
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('the plan, subscription, ledger and rollup schema', () => {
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

  async function planCodes(client: DatabaseClient): Promise<string[]> {
    const rows = await client.query('SELECT code FROM plans ORDER BY code');
    return rows.rows.map((row) => String(row['code']));
  }

  async function insertTenant(client: DatabaseClient, slug: string): Promise<string> {
    const answer = await client.query(
      'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
      ['Acme Instruments', slug],
    );
    return String(answer.rows[0]?.['id']);
  }

                                                                                   
  async function insertPlan(
    client: DatabaseClient,
    changes: Partial<typeof FREE_PLAN> = {},
  ): Promise<void> {
    const plan = { ...FREE_PLAN, ...changes };
    await client.query(
      `INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit,
         monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano,
         cached_input_token_price_nano, output_token_price_nano, pricing_version)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        plan.code,
        plan.name,
        plan.monthly_api_call_limit,
        plan.monthly_ai_token_limit,
        plan.monthly_cost_budget_nano,
        plan.api_call_price_nano,
        plan.input_token_price_nano,
        plan.cached_input_token_price_nano,
        plan.output_token_price_nano,
        plan.pricing_version,
      ],
    );
  }

  async function insertSubscription(
    client: DatabaseClient,
    tenantId: string,
    changes: Record<string, unknown> = {},
  ): Promise<void> {
    await client.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, provider, provider_subscription_id,
         current_period_start, current_period_end)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        tenantId,
        changes['plan_code'] ?? FREE_PLAN.code,
        changes['provider'] ?? 'stripe',
        changes['provider_subscription_id'] ?? null,
        changes['current_period_start'] ?? PERIOD_START,
        changes['current_period_end'] ?? PERIOD_END,
      ],
    );
  }

  async function insertEvent(
    client: DatabaseClient,
    tenantId: string,
    changes: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> {
    const answer = await client.query(
      `INSERT INTO usage_events (tenant_id, idempotency_key, request_fingerprint,
         usage_dimension, usage_type, quantity, cost_nano, period_start, period_end,
         usage_detail, response_snapshot, provider, provider_request_id, pricing_version)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [
        tenantId,
        changes['idempotency_key'] ?? 'call-001',
        changes['request_fingerprint'] ?? 'fingerprint-001',
        changes['usage_dimension'] ?? 'api_call',
        changes['usage_type'] ?? 'api_call',
        changes['quantity'] ?? 1,
        changes['cost_nano'] ?? 2000000,
        changes['period_start'] ?? PERIOD_START,
        changes['period_end'] ?? PERIOD_END,
        changes['usage_detail'] ?? null,
        changes['response_snapshot'] ?? { answer: 'ok' },
        changes['provider'] ?? 'stripe',
        changes['provider_request_id'] ?? null,
        changes['pricing_version'] ?? 'v1',
      ],
    );
    return answer.rows[0] ?? {};
  }

  function eventInsert(
    tenantId: string,
    overrides: Record<string, unknown>,
  ): [string, readonly unknown[]] {
    const names = [
      'tenant_id',
      'idempotency_key',
      'request_fingerprint',
      'usage_dimension',
      'usage_type',
      'quantity',
      'cost_nano',
      'period_start',
      'period_end',
      'usage_detail',
      'response_snapshot',
      'provider',
      'provider_request_id',
      'pricing_version',
    ];
    const values: unknown[] = [
      tenantId,
      'call-001',
      'fingerprint-001',
      'api_call',
      'api_call',
      1,
      2000000,
      PERIOD_START,
      PERIOD_END,
      null,
      { answer: 'ok' },
      'stripe',
      null,
      'v1',
    ];

    for (const [name, value] of Object.entries(overrides)) {
      values[names.indexOf(name)] = value;
    }

    const placeholders = names.map((_, index) => `$${index + 1}`).join(', ');
    return [`INSERT INTO usage_events (${names.join(', ')}) VALUES (${placeholders})`, values];
  }

  describe('the catalogue', () => {
    it('IT-SCH-02 has the four tables', async () => {
      const client = await migratedDatabase('meterline_it_sch_02_a');

      const tables = await client.query(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = 'public'
           AND table_name IN ('plans', 'subscriptions', 'usage_events', 'usage_rollups')
         ORDER BY table_name`,
      );

      expect(tables.rows.map((row) => row['table_name'])).toEqual([
        'plans',
        'subscriptions',
        'usage_events',
        'usage_rollups',
      ]);
    });

    it('has every column with the stated type, nullability and default', async () => {
      const client = await migratedDatabase('meterline_it_sch_02_b');

      for (const [table, expected] of [
        ['plans', PLANS_COLUMNS],
        ['subscriptions', SUBSCRIPTIONS_COLUMNS],
        ['plan_changes', PLAN_CHANGES_COLUMNS],
        ['usage_events', USAGE_EVENTS_COLUMNS],
        ['usage_rollups', USAGE_ROLLUPS_COLUMNS],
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

    it('has every named constraint', async () => {
      const client = await migratedDatabase('meterline_it_sch_02_c');

      const constraints = await client.query(
        `SELECT conname FROM pg_constraint
         WHERE conrelid IN ('plans'::regclass, 'subscriptions'::regclass,
                            'plan_changes'::regclass, 'usage_events'::regclass,
                            'usage_rollups'::regclass)
         ORDER BY conname`,
      );
      const names = constraints.rows.map((row) => row['conname']);

      for (const name of [
        'plan_changes_period_valid',
        'plan_changes_plans_differ',
        'plans_api_limit_positive',
        'plans_token_limit_positive',
        'plans_budget_non_negative',
        'plans_prices_non_negative',
        'plans_cached_cheaper_than_fresh',
        'subscriptions_period_valid',
        'subscriptions_provider_valid',
        'usage_events_key_length',
        'usage_events_quantity_non_negative',
        'usage_events_cost_non_negative',
        'usage_events_period_valid',
        'usage_events_token_detail_valid',
        'usage_rollups_quantity_non_negative',
        'usage_rollups_cost_non_negative',
        'usage_rollups_period_valid',
      ]) {
        expect(names).toContain(name);
      }

      console.log('the constraints', names);
    });

    it('has every named index', async () => {
      const client = await migratedDatabase('meterline_it_sch_02_d');

      const indexes = await client.query(
        `SELECT indexname, indexdef FROM pg_indexes
         WHERE schemaname = 'public'
           AND tablename IN ('plans', 'subscriptions', 'usage_events', 'usage_rollups')
         ORDER BY indexname`,
      );
      const defined = new Map(
        indexes.rows.map((row) => [String(row['indexname']), String(row['indexdef'])]),
      );

      expect(defined.get('subscriptions_provider_subscription_id_key')).toContain(
        'CREATE UNIQUE INDEX',
      );
      expect(defined.get('usage_events_tenant_idempotency_key')).toContain('CREATE UNIQUE INDEX');
      expect(defined.get('usage_events_rollup_idx')).toContain('CREATE INDEX');
      expect(defined.get('usage_events_listing_idx')).toContain('CREATE INDEX');
      expect(defined.get('usage_events_provider_request_idx')).toContain('CREATE INDEX');
      expect(defined.get('usage_rollups_tenant_period_dimension')).toContain('CREATE UNIQUE INDEX');

                                                                                            
      expect(defined.get('usage_events_provider_request_idx')).not.toContain('UNIQUE');
      expect(defined.get('subscriptions_provider_subscription_id_key')).toContain(
        'WHERE (provider_subscription_id IS NOT NULL)',
      );

      console.log('the indexes', [...defined.entries()]);
    });

    it('never lets a floating-point or exact-numeric column into the schema', async () => {
      const client = await migratedDatabase('meterline_it_sch_02_e');

      const floats = await client.query(
        `SELECT table_name, column_name, data_type FROM information_schema.columns
         WHERE table_schema = 'public'
           AND data_type IN ('real', 'double precision', 'numeric', 'decimal')
         ORDER BY table_name, column_name`,
      );

      expect(floats.rows).toEqual([]);
    });

    it('carries a tenant reference on every business table and none on the plan', async () => {
      const client = await migratedDatabase('meterline_it_sch_02_f');

      const columns = await client.query(
        `SELECT table_name, column_name, is_nullable FROM information_schema.columns
         WHERE table_schema = 'public' AND column_name = 'tenant_id'
           AND table_name IN ('plans', 'subscriptions', 'usage_events', 'usage_rollups')
         ORDER BY table_name`,
      );

                                                                              
      expect(columns.rows.map((row) => row['table_name'])).toEqual([
        'subscriptions',
        'usage_events',
        'usage_rollups',
      ]);
      expect(columns.rows.map((row) => row['is_nullable'])).toEqual(['NO', 'NO', 'NO']);

                                                                  
      const references = await client.query(
        `SELECT conname, confdeltype FROM pg_constraint
         WHERE contype = 'f' AND conrelid IN ('subscriptions'::regclass,
                                              'usage_events'::regclass,
                                              'usage_rollups'::regclass)
         ORDER BY conname`,
      );
      expect(references.rows.map((row) => row['conname'])).toEqual([
        'subscriptions_plan_code_fkey',
        'subscriptions_tenant_id_fkey',
        'usage_events_tenant_id_fkey',
        'usage_rollups_tenant_id_fkey',
      ]);
      expect(references.rows.map((row) => row['confdeltype'])).toEqual(['r', 'r', 'r', 'r']);
    });
  });

  describe('the plan', () => {
    it('refuses a plan without a positive allowance on both dimensions', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_a');
      const before = await planCodes(client);

      const calls = await refuses(
        client,
        'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        ['zero-calls', 'Zero', 0, 100000, 500000000, 2000000, 300, 30, 1500, 'v1'],
      );
      expect(calls.code).toBe('23514');
      expect(calls.constraint).toBe('plans_api_limit_positive');

      const tokens = await refuses(
        client,
        'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        ['zero-tokens', 'Zero', 1000, 0, 500000000, 2000000, 300, 30, 1500, 'v1'],
      );
      expect(tokens.code).toBe('23514');
      expect(tokens.constraint).toBe('plans_token_limit_positive');

      expect(await planCodes(client)).toEqual(before);
    });

    it('refuses a plan with a negative budget and a negative price', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_b');
      const before = await planCodes(client);

      const budget = await refuses(
        client,
        'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        ['bad-budget', 'Bad', 1000, 100000, -1, 2000000, 300, 30, 1500, 'v1'],
      );
      expect(budget.code).toBe('23514');
      expect(budget.constraint).toBe('plans_budget_non_negative');

      const price = await refuses(
        client,
        'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        ['bad-price', 'Bad', 1000, 100000, 500000000, -1, 300, 30, 1500, 'v1'],
      );
      expect(price.code).toBe('23514');
      expect(price.constraint).toBe('plans_prices_non_negative');

      expect(await planCodes(client)).toEqual(before);
    });

    it('refuses a cached price that is not below the fresh price', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_c');
      const before = await planCodes(client);

      const equal = await refuses(
        client,
        'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        ['cached-equal', 'Cached', 1000, 100000, 500000000, 2000000, 300, 300, 1500, 'v1'],
      );
      expect(equal.code).toBe('23514');
      expect(equal.constraint).toBe('plans_cached_cheaper_than_fresh');
      console.log('the refusal', equal.message);

      const dearer = await refuses(
        client,
        'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        ['cached-dearer', 'Cached', 1000, 100000, 500000000, 2000000, 300, 301, 1500, 'v1'],
      );
      expect(dearer.constraint).toBe('plans_cached_cheaper_than_fresh');

      expect(await planCodes(client)).toEqual(before);
    });

    it('accepts a cached price exactly one nano-USD below the fresh price', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_d');

      await insertPlan(client, { code: 'cached-one-below', cached_input_token_price_nano: 299 });

      const stored = await client.query(
        'SELECT cached_input_token_price_nano FROM plans WHERE code = $1',
        ['cached-one-below'],
      );
      expect(Number(stored.rows[0]?.['cached_input_token_price_nano'])).toBe(299);
    });
  });

  describe('the subscription', () => {
    it('gives a tenant exactly one subscription', async () => {
      const client = await migratedDatabase('meterline_it_sch_04_a');

      const tenant = await insertTenant(client, 'acme');
      await insertSubscription(client, tenant);

      const second = await refuses(
        client,
        `INSERT INTO subscriptions (tenant_id, plan_code, current_period_start, current_period_end)
         VALUES ($1, $2, $3, $4)`,
        [tenant, FREE_PLAN.code, PERIOD_START, PERIOD_END],
      );
      expect(second.code).toBe('23505');

      const remaining = await client.query('SELECT count(*) AS total FROM subscriptions');
      expect(Number(remaining.rows[0]?.['total'])).toBe(1);
    });

    it('refuses a provider outside the integrated set and a backwards period', async () => {
      const client = await migratedDatabase('meterline_it_sch_04_b');

      const tenant = await insertTenant(client, 'acme');

      const provider = await refuses(
        client,
        `INSERT INTO subscriptions (tenant_id, plan_code, provider, current_period_start, current_period_end)
         VALUES ($1, $2, $3, $4, $5)`,
        [tenant, FREE_PLAN.code, 'paypal', PERIOD_START, PERIOD_END],
      );
      expect(provider.code).toBe('23514');
      expect(provider.constraint).toBe('subscriptions_provider_valid');

      const period = await refuses(
        client,
        `INSERT INTO subscriptions (tenant_id, plan_code, current_period_start, current_period_end)
         VALUES ($1, $2, $3, $4)`,
        [tenant, FREE_PLAN.code, PERIOD_END, PERIOD_START],
      );
      expect(period.code).toBe('23514');
      expect(period.constraint).toBe('subscriptions_period_valid');

      const remaining = await client.query('SELECT count(*) AS total FROM subscriptions');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });

    it('refuses a provider subscription identifier that another tenant already holds', async () => {
      const client = await migratedDatabase('meterline_it_sch_04_c');

      const first = await insertTenant(client, 'acme');
      const second = await insertTenant(client, 'another');
      await insertSubscription(client, first, { provider_subscription_id: 'sub_123' });

      const refusal = await refuses(
        client,
        `INSERT INTO subscriptions (tenant_id, plan_code, provider_subscription_id, current_period_start, current_period_end)
         VALUES ($1, $2, $3, $4, $5)`,
        [second, FREE_PLAN.code, 'sub_123', PERIOD_START, PERIOD_END],
      );
      expect(refusal.code).toBe('23505');
      expect(refusal.constraint).toBe('subscriptions_provider_subscription_id_key');
    });

    it('accepts a subscription whose provider identifier is absent', async () => {
      const client = await migratedDatabase('meterline_it_sch_04_d');

      const first = await insertTenant(client, 'acme');
      const second = await insertTenant(client, 'another');
      await insertSubscription(client, first);
      await insertSubscription(client, second);

      const remaining = await client.query(
        'SELECT count(*) AS total FROM subscriptions WHERE provider_subscription_id IS NULL',
      );
      expect(Number(remaining.rows[0]?.['total'])).toBe(2);
    });
  });

  describe('the ledger', () => {
    it('records an event that says who was charged, for what and in which period', async () => {
      const client = await migratedDatabase('meterline_it_sch_05_a');
      const tenant = await insertTenant(client, 'acme');

      const event = await insertEvent(client, tenant, {
        idempotency_key: 'call-001',
        usage_dimension: 'ai_token',
        usage_type: 'ai_token',
        quantity: 1552,
        cost_nano: 667200,
        usage_detail: {
          inputTokens: 1240,
          cachedInputTokens: 640,
          outputTokens: 312,
          reasoningTokens: 118,
          reasoningReported: true,
        },
      });

      expect(event['tenant_id']).toBe(tenant);
      expect(event['usage_dimension']).toBe('ai_token');
      expect(event['quantity']).toBe(1552);
      expect(event['cost_nano']).toBe(667200);
      expect(event['pricing_version']).toBe('v1');
      expect(event['period_start']).toBeInstanceOf(Date);
      expect(event['period_end']).toBeInstanceOf(Date);
      expect(event['usage_detail']).toEqual({
        inputTokens: 1240,
        cachedInputTokens: 640,
        outputTokens: 312,
        reasoningTokens: 118,
        reasoningReported: true,
      });

      console.log('the recorded event', event);
    });

    it('refuses a second event for the same tenant and key', async () => {
      const client = await migratedDatabase('meterline_it_sch_05_b');
      const tenant = await insertTenant(client, 'acme');

      await insertEvent(client, tenant, { idempotency_key: 'call-001' });

      const refusal = await refuses(
        client,
        `INSERT INTO usage_events (tenant_id, idempotency_key, request_fingerprint, usage_dimension,
           usage_type, quantity, cost_nano, period_start, period_end, response_snapshot,
           provider, pricing_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          tenant,
          'call-001',
          'fingerprint-002',
          'api_call',
          'api_call',
          1,
          2000000,
          PERIOD_START,
          PERIOD_END,
          { answer: 'ok' },
          'stripe',
          'v1',
        ],
      );
      expect(refusal.code).toBe('23505');
      expect(refusal.constraint).toBe('usage_events_tenant_idempotency_key');

      const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
      expect(Number(remaining.rows[0]?.['total'])).toBe(1);
    });

    it('accepts the same key for a different tenant', async () => {
      const client = await migratedDatabase('meterline_it_sch_05_c');

      const first = await insertTenant(client, 'acme');
      const second = await insertTenant(client, 'another');
      await insertEvent(client, first, { idempotency_key: 'call-001' });
      await insertEvent(client, second, { idempotency_key: 'call-001' });

      const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
      expect(Number(remaining.rows[0]?.['total'])).toBe(2);
    });

    it('refuses a duplicated key even when two writers race for it', async () => {
      const client = await migratedDatabase('meterline_it_sch_05_d');
      const tenant = await insertTenant(client, 'acme');

      const other = new DatabaseClient({
        url: urlOf('meterline_it_sch_05_d'),
        maxConnections: 2,
        statementTimeoutMs: 30_000,
      });
      clients.push(other);

                                                                                           
      const first = client.transaction(async (tx) => {
        await tx.query(
          `INSERT INTO usage_events (tenant_id, idempotency_key, request_fingerprint,
             usage_dimension, usage_type, quantity, cost_nano, period_start, period_end,
             response_snapshot, provider, pricing_version)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            tenant,
            'call-001',
            'fingerprint-001',
            'api_call',
            'api_call',
            1,
            2000000,
            PERIOD_START,
            PERIOD_END,
            { answer: 'ok' },
            'stripe',
            'v1',
          ],
        );
        await wait(300);
      });
      await wait(100);

      const refusal = await refuses(
        other,
        `INSERT INTO usage_events (tenant_id, idempotency_key, request_fingerprint,
           usage_dimension, usage_type, quantity, cost_nano, period_start, period_end,
           response_snapshot, provider, pricing_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          tenant,
          'call-001',
          'fingerprint-002',
          'api_call',
          'api_call',
          1,
          2000000,
          PERIOD_START,
          PERIOD_END,
          { answer: 'ok' },
          'stripe',
          'v1',
        ],
      );
      await first;

      expect(refusal.code).toBe('23505');
      expect(refusal.constraint).toBe('usage_events_tenant_idempotency_key');

      const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
      expect(Number(remaining.rows[0]?.['total'])).toBe(1);
      console.log('the race', { rows: 1, refused: refusal.constraint });
    });

    it('refuses impossible values', async () => {
      const client = await migratedDatabase('meterline_it_sch_05_e');
      const tenant = await insertTenant(client, 'acme');

      const quantity = await refuses(client, ...eventInsert(tenant, { quantity: -1 }));
      expect(quantity.code).toBe('23514');
      expect(quantity.constraint).toBe('usage_events_quantity_non_negative');

      const cost = await refuses(client, ...eventInsert(tenant, { cost_nano: -1 }));
      expect(cost.code).toBe('23514');
      expect(cost.constraint).toBe('usage_events_cost_non_negative');

      const period = await refuses(
        client,
        ...eventInsert(tenant, { period_start: PERIOD_END, period_end: PERIOD_START }),
      );
      expect(period.code).toBe('23514');
      expect(period.constraint).toBe('usage_events_period_valid');

      const key = await refuses(client, ...eventInsert(tenant, { idempotency_key: '' }));
      expect(key.code).toBe('23514');
      expect(key.constraint).toBe('usage_events_key_length');

      const long = await refuses(
        client,
        ...eventInsert(tenant, { idempotency_key: 'k'.repeat(256) }),
      );
      expect(long.constraint).toBe('usage_events_key_length');

      const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });

    it('accepts an event whose quantity and cost are both zero', async () => {
      const client = await migratedDatabase('meterline_it_sch_05_f');
      const tenant = await insertTenant(client, 'acme');

      await insertEvent(client, tenant, { quantity: 0, cost_nano: 0 });

      const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
      expect(Number(remaining.rows[0]?.['total'])).toBe(1);
    });

    it('refuses a token breakdown that disagrees with itself', async () => {
      const client = await migratedDatabase('meterline_it_sch_05_g');
      const tenant = await insertTenant(client, 'acme');

      const cached = await refuses(
        client,
        ...eventInsert(tenant, { usage_detail: { inputTokens: 100, cachedInputTokens: 200 } }),
      );
      expect(cached.code).toBe('23514');
      expect(cached.constraint).toBe('usage_events_token_detail_valid');

      const reasoning = await refuses(
        client,
        ...eventInsert(tenant, { usage_detail: { outputTokens: 100, reasoningTokens: 200 } }),
      );
      expect(reasoning.constraint).toBe('usage_events_token_detail_valid');

      const negative = await refuses(
        client,
        ...eventInsert(tenant, { usage_detail: { inputTokens: -5 } }),
      );
      expect(negative.code).toBe('23514');
      expect(negative.constraint).toBe('usage_events_token_detail_valid');

      const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });

    it('accepts a breakdown whose counts sit exactly on their limits', async () => {
      const client = await migratedDatabase('meterline_it_sch_05_h');
      const tenant = await insertTenant(client, 'acme');

      await insertEvent(client, tenant, {
        idempotency_key: 'call-001',
        usage_detail: { inputTokens: 100, cachedInputTokens: 100, outputTokens: 100 },
      });
                                                                                           
      await insertEvent(client, tenant, {
        idempotency_key: 'call-002',
        usage_detail: {
          inputTokens: 100,
          cachedInputTokens: 40,
          outputTokens: 100,
          reasoningReported: false,
        },
      });
                                                       
      await insertEvent(client, tenant, { idempotency_key: 'call-003', usage_detail: null });

      const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
      expect(Number(remaining.rows[0]?.['total'])).toBe(3);
    });
  });

  describe('the rollup', () => {
    it('refuses a second row for the same tenant, period and dimension', async () => {
      const client = await migratedDatabase('meterline_it_sch_06_a');
      const tenant = await insertTenant(client, 'acme');

      await client.query(
        `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [tenant, PERIOD_START, PERIOD_END, 'ai_token', 1552, 667200],
      );

      const refusal = await refuses(
        client,
        `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [tenant, PERIOD_START, PERIOD_END, 'ai_token', 1552, 667200],
      );
      expect(refusal.code).toBe('23505');
      expect(refusal.constraint).toBe('usage_rollups_tenant_period_dimension');

      const remaining = await client.query('SELECT count(*) AS total FROM usage_rollups');
      expect(Number(remaining.rows[0]?.['total'])).toBe(1);
    });

    it('accepts a different dimension, a different period and a different tenant', async () => {
      const client = await migratedDatabase('meterline_it_sch_06_b');
      const tenant = await insertTenant(client, 'acme');
      const other = await insertTenant(client, 'another');

      await client.query(
        `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [tenant, PERIOD_START, PERIOD_END, 'ai_token', 1552, 667200],
      );
      await client.query(
        `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [tenant, PERIOD_START, PERIOD_END, 'api_call', 1, 2000000],
      );
      await client.query(
        `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [tenant, '2026-02-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z', 'ai_token', 10, 10],
      );
      await client.query(
        `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [other, PERIOD_START, PERIOD_END, 'ai_token', 10, 10],
      );

      const remaining = await client.query('SELECT count(*) AS total FROM usage_rollups');
      expect(Number(remaining.rows[0]?.['total'])).toBe(4);
    });

    it('refuses a negative quantity and a negative cost of its own', async () => {
      const client = await migratedDatabase('meterline_it_sch_06_c');
      const tenant = await insertTenant(client, 'acme');

      const quantity = await refuses(
        client,
        `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [tenant, PERIOD_START, PERIOD_END, 'ai_token', -1, 10],
      );
      expect(quantity.code).toBe('23514');
      expect(quantity.constraint).toBe('usage_rollups_quantity_non_negative');

      const cost = await refuses(
        client,
        `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [tenant, PERIOD_START, PERIOD_END, 'ai_token', 10, -1],
      );
      expect(cost.constraint).toBe('usage_rollups_cost_non_negative');

      const period = await refuses(
        client,
        `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [tenant, PERIOD_END, PERIOD_START, 'ai_token', 10, 10],
      );
      expect(period.constraint).toBe('usage_rollups_period_valid');

      const remaining = await client.query('SELECT count(*) AS total FROM usage_rollups');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });
  });

  describe('the provenance', () => {
    it('records this increment’s migration with its checksum', async () => {
      const client = await migratedDatabase('meterline_it_sch_07_a');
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
      const client = await migratedDatabase('meterline_it_sch_07_b');
      const runner = new MigrationRunner(client, readMigrations(MIGRATIONS));
      const expected = readMigrations(MIGRATIONS).map((migration) => migration.version);

      const outcome = await runner.apply();

      expect(outcome.applied).toEqual([]);
      expect(outcome.alreadyApplied).toEqual(expected);
    });
  });
});
