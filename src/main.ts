import 'reflect-metadata';
import { startService, StartupRefused } from './bootstrap';
import { SERVICE_ID } from './service-identity';

async function main(): Promise<void> {
  try {
    await startService({
      env: process.env,
      exit: (code) => {
        process.exit(code);
      },
    });
  } catch (error) {
    if (error instanceof StartupRefused) {
      process.stderr.write(`${SERVICE_ID} cannot start: the environment is not usable.\n`);
      for (const problem of error.problems) {
        process.stderr.write(`  - ${problem.variable}: ${problem.reason} ${problem.remedy}\n`);
      }
    } else {
      const reason = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${SERVICE_ID} cannot start: ${reason}\n`);
    }
    process.exit(1);
  }
}

void main();
