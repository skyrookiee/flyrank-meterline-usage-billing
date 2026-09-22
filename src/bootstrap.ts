import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import { AppModule } from './app.module';
import type { ServiceConfiguration } from './config/configuration';
import type { ConfigurationProblem } from './config/validate';
import { validateConfiguration } from './config/validate';
import { DatabaseClient } from './database/database-client';
import { ErrorContractFilter } from './errors/error-contract.filter';
import { HealthService } from './health/health.service';
import { ServiceState } from './health/service-state';
import { RequestIdMiddleware } from './http/request-id.middleware';
import { createShutdownHandler } from './lifecycle';
import { effectiveLogLevel, setLogLevel, writeLog } from './logging/logger';
import { SERVICE_ID, SERVICE_VERSION } from './service-identity';

   
                   
  
                                                                                      
                                                                                      
                                                                                      
                                                                                        
                                       
   

export interface ServiceOptions {
  readonly env: NodeJS.ProcessEnv;
  readonly exit: (code: number) => void;
}

export interface RunningService {
  readonly app: INestApplication;
  readonly config: ServiceConfiguration;
  readonly health: HealthService;
  readonly state: ServiceState;
  readonly requestIdentity: RequestIdMiddleware;
  readonly errorContract: ErrorContractFilter;
                                                               
  readonly database: DatabaseClient;
  readonly stop: () => void;
}

                                                           
export class StartupRefused extends Error {
  constructor(readonly problems: readonly ConfigurationProblem[]) {
    super('The environment is not usable.');
    this.name = 'StartupRefused';
  }
}

                                
export class BindRefused extends Error {
  constructor(
    readonly port: number,
    readonly reason: string,
  ) {
    super(`The port ${port} could not be bound: ${reason}`);
    this.name = 'BindRefused';
  }
}

   
                                 
  
                                                                                           
                                                                       
   
export async function startService(options: ServiceOptions): Promise<RunningService> {
  const result = validateConfiguration(options.env);
  if (!result.ok) {
    throw new StartupRefused(result.problems);
  }
  const config = result.config;

                                                                                          
                                            
  setLogLevel(effectiveLogLevel(config.logLevel, config.nodeEnv));

                                                                                              
                                                
  const app = await NestFactory.create(AppModule.forService(config), {
    logger: false,
    rawBody: true,
  });

                                                                                  
  const http = app.getHttpAdapter().getInstance() as { disable?: (name: string) => void };
  http.disable?.('x-powered-by');

  const state = app.get(ServiceState);
  const health = app.get(HealthService);
  const database = app.get(DatabaseClient);

                                                                                       
                                                                                         
               
  health.register({
    name: 'database',
    run: async () => ({ status: 'ok', latencyMs: await database.probe() }),
  });

  try {
    await app.listen(config.port);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    writeLog('error', 'service.bind_failed', { service: SERVICE_ID, port: config.port, reason });
                                                                                      
                                                   
    await app.close().catch(() => undefined);
    throw new BindRefused(config.port, reason);
  }

  writeLog('info', 'service.listening', {
    service: SERVICE_ID,
    version: SERVICE_VERSION,
    port: config.port,
                                                                                      
                                                     
    environment: config.nodeEnv ?? 'development',
  });

  const server = app.getHttpServer() as Server;
                                                                                   
                                                                                  
                                                          
  server.requestTimeout = 60_000;
  server.headersTimeout = 15_000;
  const shutdown = createShutdownHandler(app, options.exit, {
    timeoutMs: config.shutdownTimeoutMs,
    onTimeout: (timeoutMs) => {
      writeLog('warn', 'service.shutdown_timeout', { timeoutMs });
    },
    beforeClose: () => state.waitForIdle(),
    releaseIdle: () => {
      server.closeIdleConnections();
    },
    forceClose: () => {
      server.closeAllConnections();
    },
  });

  let stopping = false;
  const stop = (): void => {
    if (stopping) {
      return;
    }
    stopping = true;
    state.beginDraining();
    writeLog('info', 'service.stopping', { timeoutMs: config.shutdownTimeoutMs });
    shutdown();
  };

  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);

  return {
    app,
    config,
    health: app.get(HealthService),
    state,
    requestIdentity: app.get(RequestIdMiddleware),
    errorContract: app.get(ErrorContractFilter),
    database,
    stop,
  };
}
