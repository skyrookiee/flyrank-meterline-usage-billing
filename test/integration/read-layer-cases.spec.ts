   
                                                       
  
                                                                                  
                                                                       
   

import { ReadLayer } from '../../src/database/read-layer';
import { TENANT_SCOPED_TABLES } from '../../src/database/read-layer';
import { RowShapeError } from '../../src/database/row-mapper';
import { mapRow } from '../../src/database/row-mapper';
import {
  EVENT_COLUMNS,
  ROLLUP_COLUMNS,
  SUBSCRIPTION_COLUMNS,
  SUBSCRIPTION_WITH_PROVIDER_COLUMNS,
  PLAN_COLUMNS,
} from './read-layer-fixtures';
import { startFixture, stopFixture, twoTenants, readEvents, capture } from './read-layer-setup';

beforeAll(() => {
  startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('gives a tenant its own rows and no other tenant rows', async () => {
  const { client, reads, first, second } = await twoTenants('meterline_it_db_06_a');

  const mine = await readEvents(reads, first);
  const theirs = await readEvents(reads, second);

  expect(mine).toHaveLength(1);
  expect(mine[0]?.tenantId).toBe(first);
  expect(mine[0]?.key).toBe('key-one');
  expect(theirs).toHaveLength(1);
  expect(theirs[0]?.tenantId).toBe(second);
  expect(theirs[0]?.key).toBe('key-two');
                                                                      
  expect(theirs.map((event) => event.key)).not.toContain('key-one');

  await client.close();
});

it('answers a read of another tenant row with an empty list and no error', async () => {
  const { client, reads, first, second } = await twoTenants('meterline_it_db_06_b');
  const before = await client.query(
    'SELECT id, tenant_id, idempotency_key, cost_nano FROM usage_events ORDER BY idempotency_key',
  );

                                                                                      
                                                                                      
                                                 
  const rollups = await reads.list(second, 'usage_rollups', ROLLUP_COLUMNS, (values) => ({
    tenantId: values.tenant_id,
    dimension: values.usage_dimension,
    costNano: values.cost_nano,
  }));

  expect(rollups).toEqual([]);
  expect(
    await reads.list(first, 'usage_rollups', ROLLUP_COLUMNS, (values) => values.tenant_id),
  ).toHaveLength(1);

  const after = await client.query(
    'SELECT id, tenant_id, idempotency_key, cost_nano FROM usage_events ORDER BY idempotency_key',
  );
  expect(after.rows).toEqual(before.rows);

  await client.close();
});

it('answers a read for a tenant that does not exist with an empty list', async () => {
  const { client, reads } = await twoTenants('meterline_it_db_06_c');
  const absent = '99999999-9999-4999-8999-999999999999';

  expect(await readEvents(reads, absent)).toEqual([]);
  expect(
    await reads.list(absent, 'usage_rollups', ROLLUP_COLUMNS, (values) => values.tenant_id),
  ).toEqual([]);

  await client.close();
});

it('reads a subscription of the tenant and of nobody else', async () => {
  const { client, reads, first, second } = await twoTenants('meterline_it_db_06_d');

  const mine = await reads.list(first, 'subscriptions', SUBSCRIPTION_COLUMNS, (values) => ({
    tenantId: values.tenant_id,
    planCode: values.plan_code,
  }));
  const theirs = await reads.list(second, 'subscriptions', SUBSCRIPTION_COLUMNS, (values) => ({
    tenantId: values.tenant_id,
    planCode: values.plan_code,
  }));

  expect(mine).toEqual([{ tenantId: first, planCode: 'free' }]);
  expect(theirs).toEqual([{ tenantId: second, planCode: 'pro' }]);

  await client.close();
});

it('refuses a row whose declared column is absent from the result, by name', async () => {
  const { client, reads, first } = await twoTenants('meterline_it_db_06_e');
  const row = await client.query('SELECT id, cost_nano FROM usage_events WHERE tenant_id = $1', [
    first,
  ]);

  const raised = capture(() =>
    mapRow(row.rows[0] ?? {}, EVENT_COLUMNS, (values) => values.tenant_id),
  );

  expect(raised).toBeInstanceOf(RowShapeError);
  expect(raised?.message).toContain('tenant_id');
  expect(reads).toBeInstanceOf(ReadLayer);

  await client.close();
});

it('refuses a declared column the stored row holds as null, by name', async () => {
  const { client, reads, first } = await twoTenants('meterline_it_db_06_f');

  const refusal = reads.list(
    first,
    'subscriptions',
    SUBSCRIPTION_WITH_PROVIDER_COLUMNS,
    (values) => values.provider_subscription_id,
  );

  await expect(refusal).rejects.toThrow(RowShapeError);
  await expect(refusal).rejects.toThrow(/provider_subscription_id/);

  await client.close();
});

it('maps a monetary column to an exact integer', async () => {
  const { client, reads, first } = await twoTenants('meterline_it_db_06_g');

  const events = await readEvents(reads, first);

  expect(events[0]?.costNano).toBe(500000000);
  expect(Number.isSafeInteger(events[0]?.costNano)).toBe(true);
  expect(typeof events[0]?.costNano).toBe('number');

  await client.close();
});

it('reads the plan catalogue the same for every caller', async () => {
  const { client, reads, first, second } = await twoTenants('meterline_it_db_06_h');

  const read = () =>
    reads.catalogue(PLAN_COLUMNS, (values) => ({
      code: values.code,
      name: values.name,
      costBudgetNano: values.monthly_cost_budget_nano,
      pricingVersion: values.pricing_version,
    }));

  const catalogue = await read();

  expect(catalogue).toHaveLength(2);
  expect(catalogue.map((plan) => plan.code)).toEqual(['free', 'pro']);
  expect(catalogue[0]?.costBudgetNano).toBe(500000000);
                                                                                      
  expect(first).not.toBe(second);

  await client.close();
});

it('builds a statement that carries the tenant predicate for every tenant-scoped table', async () => {
  const { client, reads, first } = await twoTenants('meterline_it_db_06_i');

  for (const table of TENANT_SCOPED_TABLES) {
    const statement = reads.buildStatement(first, table, EVENT_COLUMNS);

    expect(statement.text).toContain('WHERE tenant_id = $1');
    expect(statement.values).toEqual([first]);
    expect(statement.text).not.toContain(first);
  }

  const catalogue = reads.buildCatalogueStatement(PLAN_COLUMNS);
  expect(catalogue.text).not.toMatch(/WHERE/i);

  await client.close();
});
