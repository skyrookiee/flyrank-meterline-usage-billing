   
                                                     
  
                                                                                      
                                                                                     
                        
   

import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { MIGRATIONS } from './operational-schema-fixtures';
import type { Refusal } from './operational-schema-fixtures';

                                       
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

export async function insertTenant(client: DatabaseClient, slug: string): Promise<string> {
  const answer = await client.query(
    'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
    ['Acme Instruments', slug],
  );
  return String(answer.rows[0]?.['id']);
}

export async function insertProviderEvent(
  client: DatabaseClient,
  changes: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const answer = await client.query(
    `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
         outcome, payload)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
    [
      changes['provider'] ?? 'stripe',
      changes['provider_event_id'] ?? 'evt_001',
      changes['event_type'] ?? 'customer.subscription.updated',
      changes['signature_valid'] ?? true,
      changes['outcome'] ?? 'applied',
      changes['payload'] ?? { id: 'evt_001', type: 'customer.subscription.updated' },
    ],
  );
  return answer.rows[0] ?? {};
}

export async function insertJobRun(
  client: DatabaseClient,
  changes: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const answer = await client.query(
    `INSERT INTO job_runs (job_name, status, attempt, error_code, error_message)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
    [
      changes['job_name'] ?? 'rollup',
      changes['status'] ?? 'running',
      changes['attempt'] ?? 1,
      changes['error_code'] ?? null,
      changes['error_message'] ?? null,
    ],
  );
  return answer.rows[0] ?? {};
}

export async function insertAlert(
  client: DatabaseClient,
  changes: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const answer = await client.query(
    `INSERT INTO alerts (tenant_id, alert_type, severity, message, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
    [
      changes['tenant_id'] ?? null,
      changes['alert_type'] ?? 'job_failed',
      changes['severity'] ?? 'warning',
      changes['message'] ?? 'The job rollup failed after 3 attempts (category: timeout).',
      changes['status'] ?? 'open',
    ],
  );
  return answer.rows[0] ?? {};
}
