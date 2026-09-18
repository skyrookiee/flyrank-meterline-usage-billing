import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { validateConfiguration } from '../config/validate';
import { DatabaseClient } from '../database/database-client';
import { JobRunner } from '../jobs/job-runner';
import { JOB_DEFINITIONS } from '../jobs/registry';
import type { JobDefinition } from '../jobs/registry';

   
                                                    
  
                                                                                              
                                                                                       
                                                                                              
                                                                                                
                                                 
  
                                                                                          
                                                                                           
                                                                                            
                          
   
async function main(): Promise<number> {
  const name = process.argv[2];
  if (name === undefined) {
    process.stderr.write('usage: jobs:run <job-name>\n');
    return 1;
  }

  const configuration = validateConfiguration(process.env);
  if (!configuration.ok) {
    for (const problem of configuration.problems) {
      process.stderr.write(`- ${problem.variable}: ${problem.reason}\n`);
    }
    return 1;
  }
  const config = configuration.config;

                                                                                   
                                                                                    
  const application = await NestFactory.createApplicationContext(
    AppModule.forService(config, { scheduler: false }),
    { logger: false },
  );

  try {
    const definitions = application.get<readonly JobDefinition[]>(JOB_DEFINITIONS);
    const definition = definitions.find((candidate) => candidate.job.name === name);
    if (definition === undefined) {
      const known = definitions.map((candidate) => candidate.job.name).join(', ');
      process.stderr.write(`no job is named '${name}'. The jobs are: ${known}.\n`);
      return 1;
    }

    const runner = application.get(JobRunner);
    const outcome = await runner.execute(definition.job);

    await report(application.get(DatabaseClient), name);
    return outcome === 'succeeded' ? 0 : 1;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  } finally {
    await application.close().catch(() => undefined);
  }
}

                                                                                          
async function report(client: DatabaseClient, name: string): Promise<void> {
  const answer = await client.query(
    `SELECT attempt, status, started_at, finished_at, error_code, error_message
     FROM job_runs
     WHERE job_name = $1
     ORDER BY started_at DESC, attempt DESC
     LIMIT 5`,
    [name],
  );

  for (const row of answer.rows) {
    const code = text(row['error_code']);
    const failure = code === '' ? '' : ` ${code}`;
    process.stdout.write(`attempt ${text(row['attempt'])} ${text(row['status'])}${failure}\n`);
  }
}

function text(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }
  return '';
}

void main().then((code) => {
  process.exitCode = code;
});
