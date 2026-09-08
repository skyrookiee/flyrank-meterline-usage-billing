   
                                                          
  
                                                                                          
                                                  
   

import { DatabaseClient } from '../../src/database/database-client';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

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

                                                                           
export async function freshDatabase(name: string): Promise<DatabaseClient> {
  await admin.query(`CREATE DATABASE ${name}`);
  const client = new DatabaseClient({
    url: database.url.replace(/\/[^/]*$/, `/${name}`),
    maxConnections: 4,
    statementTimeoutMs: 30_000,
  });
  clients.push(client);
  return client;
}
