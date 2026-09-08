   
                                         
  
                                                                                      
                                                                                     
                        
   

import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { MIGRATIONS } from './schema-fixtures';
import type { Refusal } from './schema-fixtures';

                                       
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

export async function insertTenant(
  client: DatabaseClient,
  name: string,
  slug: string,
): Promise<string> {
  const answer = await client.query(
    'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
    [name, slug],
  );
  return String(answer.rows[0]?.['id']);
}
