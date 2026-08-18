import { DynamicModule, MiddlewareConsumer, Module, RequestMethod } from '@nestjs/common';
import type { NestModule } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import type { ServiceConfiguration } from './config/configuration';
import { SERVICE_CONFIGURATION } from './config/configuration';
import { DatabaseClient } from './database/database-client';
import { ErrorContractFilter } from './errors/error-contract.filter';
import { HealthModule } from './health/health.module';
import { RequestIdMiddleware } from './http/request-id.middleware';
import { PasswordHasher } from './identity/password-hasher';
import { TenantCreator } from './identity/tenant-creation';

   
                          
  
                                                                                         
                                                                                  
                                                                                
  
                                                                                         
                                                                                 
   
@Module({})
export class AppModule implements NestModule {
  static forService(config: ServiceConfiguration): DynamicModule {
    return {
      module: AppModule,
      imports: [HealthModule],
      providers: [
        { provide: SERVICE_CONFIGURATION, useValue: config },
        {
          provide: DatabaseClient,
          inject: [SERVICE_CONFIGURATION],
          useFactory: (validated: ServiceConfiguration) =>
            new DatabaseClient({
              url: validated.databaseUrl.value(),
              maxConnections: validated.databasePoolMax,
              statementTimeoutMs: validated.databaseStatementTimeoutMs,
            }),
        },
        {
          provide: PasswordHasher,
          inject: [SERVICE_CONFIGURATION],
          useFactory: (validated: ServiceConfiguration) =>
            new PasswordHasher({
              memoryKib: validated.argon2MemoryKib,
              iterations: validated.argon2Iterations,
              parallelism: validated.argon2Parallelism,
            }),
        },
        {
          provide: TenantCreator,
          inject: [DatabaseClient],
          useFactory: (database: DatabaseClient) => new TenantCreator(database),
        },
        RequestIdMiddleware,
        ErrorContractFilter,
        { provide: APP_FILTER, useExisting: ErrorContractFilter },
      ],
    };
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
