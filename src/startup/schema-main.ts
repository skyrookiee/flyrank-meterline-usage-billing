import { DatabaseClient } from '../database/database-client';
import { MigrationRunner } from '../database/migration-runner';
import { readMigrations } from '../database/migrations';
import { Database } from './postgres';
import { readSettings } from './settings';

   
                                 
  
                                                                                          
                                                                                            
                                                                                        
                                                                                             
                     
   
async function main(): Promise<number> {
  const directory = process.argv[2];
  if (directory === undefined) {
    process.stderr.write('The schema step was given no directory to apply.\n');
    return 1;
  }

  let client: DatabaseClient | undefined;
  try {
    const settings = readSettings(process.env);
    const database = new Database(settings);

    if (!(await database.isOwner())) {
      process.stderr.write('The connection is not the owner of the database.\n');
      return 1;
    }

    client = new DatabaseClient({
      url: settings.databaseUrl,
      maxConnections: 2,
      statementTimeoutMs: MIGRATION_STATEMENT_TIMEOUT_MS,
    });

    const runner = new MigrationRunner(client, readMigrations(directory));
    const outcome = await runner.apply();

    process.stdout.write(
      `applied ${outcome.applied.length}, already applied ${outcome.alreadyApplied.length}\n`,
    );
    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  } finally {
    await client?.close().catch(() => undefined);
  }
}

const MIGRATION_STATEMENT_TIMEOUT_MS = 120_000;

void main().then((code) => {
  process.exitCode = code;
});
