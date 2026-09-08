   
                                        
  
                                                                                      
                                                                                
   

import {
  PLAN_CHANGES_COLUMNS,
  PLANS_COLUMNS,
  SUBSCRIPTIONS_COLUMNS,
  USAGE_EVENTS_COLUMNS,
  USAGE_ROLLUPS_COLUMNS,
} from './usage-schema-fixtures';
import { startSchemaFixture, stopSchemaFixture, migratedDatabase } from './usage-schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
});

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
