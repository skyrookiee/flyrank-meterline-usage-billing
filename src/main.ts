import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { publicConfiguration } from './config/configuration';
import { validateConfiguration } from './config/validate';
import { createShutdownHandler } from './lifecycle';
import { SERVICE_ID } from './service-identity';

async function main(): Promise<void> {
  const logger = new Logger(SERVICE_ID);

                                                                                         
                                                                             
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

  const app = await NestFactory.create(AppModule);

  try {
    await app.listen(port);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    logger.error(`${SERVICE_ID} could not bind port ${port}: ${reason}`);
    process.exit(1);
  }

  logger.log(`configuration resolved: ${JSON.stringify(publicConfiguration(config))}`);
  logger.log(`${SERVICE_ID} is listening on port ${port}`);

  const shutdown = createShutdownHandler(app, (code) => {
    process.exit(code);
  });
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

void main();
