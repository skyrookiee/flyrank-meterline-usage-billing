import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { publicConfiguration } from './config/configuration';
import { validateConfiguration } from './config/validate';
import { createShutdownHandler } from './lifecycle';
import { effectiveLogLevel, setLogLevel, writeLog } from './logging/logger';
import { SERVICE_ID } from './service-identity';

async function main(): Promise<void> {
                                                                                         
                                                                             
  const result = validateConfiguration(process.env);
  if (!result.ok) {
    process.stderr.write(`${SERVICE_ID} cannot start: the environment is not usable.\n`);
    for (const problem of result.problems) {
      process.stderr.write(`  - ${problem.variable}: ${problem.reason} ${problem.remedy}\n`);
    }
    process.exit(1);
  }

  const config = result.config;
  const { port } = config;
  setLogLevel(effectiveLogLevel(config.logLevel, config.nodeEnv));

                                                                                          
                                            
  const app = await NestFactory.create(AppModule, { logger: false });

  try {
    await app.listen(port);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    writeLog('error', 'service.bind_failed', { service: SERVICE_ID, port, reason });
    process.exit(1);
  }

  writeLog('info', 'service.listening', {
    service: SERVICE_ID,
    port,
    configuration: publicConfiguration(config),
  });

  const shutdown = createShutdownHandler(app, (code) => {
    process.exit(code);
  });
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

void main();
