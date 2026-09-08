   
                                                          
  
                                                                                          
                                                  
   

import { DatabaseClient } from '../../src/database/database-client';
import { ReadLayer } from '../../src/database/read-layer';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { MIGRATIONS, PERIOD_START, PERIOD_END, EVENT_COLUMNS } from './read-layer-fixtures';
import type { Event } from './read-layer-fixtures';

export let database: TestDatabase;
export let admin: DatabaseClient;
const clients: DatabaseClient[] = [];

export function startFixture(): void {
  database = startTestDatabase();
  admin = new DatabaseClient({
    url: database.url,
    maxConnections: 2,
    statementTimeoutMs: 30_000,
  });
}

export async function stopFixture(): Promise<void> {
  for (const client of clients) {
    await client.close().catch(() => undefined);
  }
  await admin?.close().catch(() => undefined);
  database?.stop();
}

                                                    
export function urlOf(name: string): string {
  return database.url.replace(/\/[^/]*$/, `/${name}`);
}

                                                                       
export async function migratedDatabase(name: string): Promise<DatabaseClient> {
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

                                                                     
export async function twoTenants(name: string): Promise<{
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

export async function insertTenant(client: DatabaseClient, slug: string): Promise<string> {
  const answer = await client.query(
    'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
    ['Acme Instruments', slug],
  );
  return String(answer.rows[0]?.['id']);
}

export async function insertEvent(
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

                                                                     
export async function readEvents(reads: ReadLayer, tenantId: string): Promise<Event[]> {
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

export function capture(work: () => unknown): Error | undefined {
  try {
    work();
    return undefined;
  } catch (error) {
    return error as Error;
  }
}
