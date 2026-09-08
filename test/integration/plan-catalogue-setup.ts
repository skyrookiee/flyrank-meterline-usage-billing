   
                                                              
  
                                                                                          
                                                  
   

import { readdirSync } from 'node:fs';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { relative } from 'node:path';
import { sep } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { MIGRATIONS, SOURCE_ROOT } from './plan-catalogue-fixtures';
import type { Plan, Refusal } from './plan-catalogue-fixtures';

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

                                                                   
export async function readCatalogue(client: DatabaseClient): Promise<Plan[]> {
  const answer = await client.query(
    `SELECT code, name, monthly_api_call_limit, monthly_ai_token_limit,
            monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano,
            cached_input_token_price_nano, output_token_price_nano, pricing_version, is_active
     FROM plans ORDER BY code`,
  );
  return answer.rows as unknown as Plan[];
}

export function sourceFiles(directory: string): string[] {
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

export function nameOf(file: string): string {
  return relative(SOURCE_ROOT, file).split(sep).join('/');
}
