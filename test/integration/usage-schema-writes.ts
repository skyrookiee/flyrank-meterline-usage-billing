   
                                               
  
                                                                                      
                                                                                     
                        
   

import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { MIGRATIONS, FREE_PLAN, PERIOD_START, PERIOD_END } from './usage-schema-fixtures';
import type { Refusal } from './usage-schema-fixtures';

                                       
let database!: TestDatabase;

                                                            
let admin!: DatabaseClient;

                                                                         
export const clients: DatabaseClient[] = [];

   
                                                                                            
   
export function startSchemaFixture(): void {
  database = startTestDatabase();
  admin = new DatabaseClient({
    url: database.url,
    maxConnections: 2,
    statementTimeoutMs: 30_000,
  });
}

export async function stopSchemaFixture(): Promise<void> {
  for (const client of clients) {
    await client.close().catch(() => undefined);
  }
  await admin?.close().catch(() => undefined);
  database?.stop();
}

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

                                                                                          
export async function refuses(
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

export async function planCodes(client: DatabaseClient): Promise<string[]> {
  const rows = await client.query('SELECT code FROM plans ORDER BY code');
  return rows.rows.map((row) => String(row['code']));
}

export async function insertTenant(client: DatabaseClient, slug: string): Promise<string> {
  const answer = await client.query(
    'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
    ['Acme Instruments', slug],
  );
  return String(answer.rows[0]?.['id']);
}

                                                                                 
export async function insertPlan(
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

export async function insertSubscription(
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

export async function insertEvent(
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

export function eventInsert(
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
