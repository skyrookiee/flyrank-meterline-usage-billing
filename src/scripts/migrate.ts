import { validateConfiguration } from '../config/validate';
import { DatabaseClient } from '../database/database-client';
import { MigrationRunner } from '../database/migration-runner';
import { readMigrations } from '../database/migrations';

   
                                    
  
                                                                                           
                                                                                            
                                                                                       
   
async function main(): Promise<number> {
  const mode = process.argv[2] ?? 'apply';

  const configuration = validateConfiguration(process.env);
  if (!configuration.ok) {
    for (const problem of configuration.problems) {
      process.stderr.write(`- ${problem.variable}: ${problem.reason}\n`);
    }
    return 1;
  }

  const config = configuration.config;
  const client = new DatabaseClient({
    url: config.databaseUrl.value(),
    maxConnections: 2,
    statementTimeoutMs: config.databaseStatementTimeoutMs,
  });

  try {
    const runner = new MigrationRunner(client, readMigrations(config.migrationsDir));

    if (mode === 'status') {
      const status = await runner.status();
      report('recorded', status.recorded);
      report('expected', status.expected);
      report('pending', status.pending);
      report('changed', status.changed);
      report('unknown', status.unknown);
      return 0;
    }

    const outcome = await runner.apply();
    report('applied', outcome.applied);
    report('already applied', outcome.alreadyApplied);
    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  } finally {
    await client.close().catch(() => undefined);
  }
}

                                                                                      
function report(label: string, values: readonly string[]): void {
  process.stdout.write(`${label}: ${values.join(', ') || '(none)'}\n`);
}

void main().then((code) => {
  process.exitCode = code;
});
