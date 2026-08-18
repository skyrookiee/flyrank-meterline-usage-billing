import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { ReadLayer, TENANT_SCOPED_TABLES } from '../../src/database/read-layer';
import { RowShapeError, mapRow } from '../../src/database/row-mapper';
import type { ReadColumn } from '../../src/database/row-mapper';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                    
  
                                                                                          
                                                                                         
                                                                                          
   

const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');

const PERIOD_START = '2026-01-01T00:00:00.000Z';
const PERIOD_END = '2026-02-01T00:00:00.000Z';

const EVENT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'idempotency_key', kind: 'text' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'quantity', kind: 'integer' },
  { name: 'cost_nano', kind: 'amount' },
  { name: 'pricing_version', kind: 'text' },
] as const satisfies readonly ReadColumn[];

const ROLLUP_COLUMNS = [
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'quantity', kind: 'integer' },
  { name: 'cost_nano', kind: 'amount' },
] as const satisfies readonly ReadColumn[];

const SUBSCRIPTION_COLUMNS = [
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'plan_code', kind: 'text' },
] as const satisfies readonly ReadColumn[];

                                                                                           
const SUBSCRIPTION_WITH_PROVIDER_COLUMNS = [
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'plan_code', kind: 'text' },
  { name: 'provider_subscription_id', kind: 'text' },
] as const satisfies readonly ReadColumn[];

const PLAN_COLUMNS = [
  { name: 'code', kind: 'text' },
  { name: 'name', kind: 'text' },
  { name: 'monthly_api_call_limit', kind: 'integer' },
  { name: 'monthly_ai_token_limit', kind: 'integer' },
  { name: 'monthly_cost_budget_nano', kind: 'amount' },
  { name: 'pricing_version', kind: 'text' },
] as const satisfies readonly ReadColumn[];

interface Event {
  readonly id: string;
  readonly tenantId: string;
  readonly key: string;
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly pricingVersion: string;
}

describe('the read layer', () => {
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

                                                                       
  async function twoTenants(name: string): Promise<{
    client: DatabaseClient;
    reads: ReadLayer;
    first: string;
    second: string;
  }> {
    const client = await migratedDatabase(name);

    const first = await insertTenant(client, 'acme');
    const second = await insertTenant(client, 'another');

    await client.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, current_period_start, current_period_end)
       VALUES ($1, 'free', $2, $3)`,
      [first, PERIOD_START, PERIOD_END],
    );
    await client.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, current_period_start, current_period_end)
       VALUES ($1, 'pro', $2, $3)`,
      [second, PERIOD_START, PERIOD_END],
    );

    await insertEvent(client, first, 'key-one', 7, 500000000);
    await insertEvent(client, second, 'key-two', 3, 1000000);

    await client.query(
      `INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
       VALUES ($1, $2, $3, 'api_call', 7, 500000000)`,
      [first, PERIOD_START, PERIOD_END],
    );

    return { client, reads: new ReadLayer(client), first, second };
  }

  async function insertTenant(client: DatabaseClient, slug: string): Promise<string> {
    const answer = await client.query(
      'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
      ['Acme Instruments', slug],
    );
    return String(answer.rows[0]?.['id']);
  }

  async function insertEvent(
    client: DatabaseClient,
    tenantId: string,
    key: string,
    quantity: number,
    costNano: number,
  ): Promise<void> {
    await client.query(
      `INSERT INTO usage_events (tenant_id, idempotency_key, request_fingerprint,
                                 usage_dimension, usage_type, quantity, cost_nano,
                                 period_start, period_end, response_snapshot, provider,
                                 pricing_version)
       VALUES ($1, $2, 'fingerprint', 'api_call', 'api_call', $3, $4, $5, $6, '{}'::jsonb, 'stripe', 'v1')`,
      [tenantId, key, quantity, costNano, PERIOD_START, PERIOD_END],
    );
  }

                                                                       
  async function readEvents(reads: ReadLayer, tenantId: string): Promise<Event[]> {
    return reads.list(tenantId, 'usage_events', EVENT_COLUMNS, (values) => ({
      id: values.id,
      tenantId: values.tenant_id,
      key: values.idempotency_key,
      dimension: values.usage_dimension,
      quantity: values.quantity,
      costNano: values.cost_nano,
      pricingVersion: values.pricing_version,
    }));
  }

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
});

function capture(work: () => unknown): Error | undefined {
  try {
    work();
    return undefined;
  } catch (error) {
    return error as Error;
  }
}
