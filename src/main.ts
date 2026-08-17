import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { createShutdownHandler } from './lifecycle';
import { SERVICE_ID } from './service-identity';

const DEFAULT_PORT = 3200;
const MIN_PORT = 1;
const MAX_PORT = 65535;

   
                                                 
  
                                                                                        
                                                                                             
                         
   
function readPort(): number {
  const raw = process.env['PORT'];
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_PORT;
  }

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < MIN_PORT || parsed > MAX_PORT) {
    throw new Error(
      `PORT must be an integer between ${MIN_PORT} and ${MAX_PORT}, received "${raw}".`,
    );
  }

  return parsed;
}

async function main(): Promise<void> {
  const logger = new Logger(SERVICE_ID);

  let port: number;
  try {
    port = readPort();
  } catch (error) {
    logger.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  const app = await NestFactory.create(AppModule);

  try {
    await app.listen(port);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    logger.error(`${SERVICE_ID} could not bind port ${port}: ${reason}`);
    process.exit(1);
  }

  logger.log(`${SERVICE_ID} is listening on port ${port}`);

  const shutdown = createShutdownHandler(app, (code) => {
    process.exit(code);
  });
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

void main();
