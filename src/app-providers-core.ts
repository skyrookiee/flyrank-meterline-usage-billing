   
                                                              
  
                                                                                      
                                                                                         
                     
   

import type { Provider } from '@nestjs/common';
import { CLOCK } from './clock';
import { SYSTEM_CLOCK } from './clock';
import type { Clock } from './clock';
import type { ServiceConfiguration } from './config/configuration';
import { SERVICE_CONFIGURATION } from './config/configuration';
import { DatabaseClient } from './database/database-client';
import { ReadLayer } from './database/read-layer';
import { AccessTokenService } from './identity/access-token';
import { LoginService } from './identity/login';
import { CurrentPrincipalQuery } from './identity/current-principal';
import { PasswordHasher } from './identity/password-hasher';
import { RegistrationService } from './identity/registration';
import { TenantCreator } from './identity/tenant-creation';
import { TenantStateReader } from './identity/tenant-state';

   
                                   
  
                                                       
   
export function providers(): Provider[] {
  return [
    { provide: CLOCK, useValue: SYSTEM_CLOCK },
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
    {
      provide: ReadLayer,
      inject: [DatabaseClient],
      useFactory: (database: DatabaseClient) => new ReadLayer(database),
    },
    {
      provide: AccessTokenService,
      inject: [SERVICE_CONFIGURATION, CLOCK],
      useFactory: (validated: ServiceConfiguration, clock: Clock) =>
        new AccessTokenService(
          validated.jwtSecret.value(),
          validated.sessionTtlHours * 60 * 60,
          clock,
        ),
    },
    {
      provide: RegistrationService,
      inject: [DatabaseClient, TenantCreator, PasswordHasher, AccessTokenService, CLOCK],
      useFactory: (
        database: DatabaseClient,
        tenants: TenantCreator,
        hasher: PasswordHasher,
        tokens: AccessTokenService,
        clock: Clock,
      ) => new RegistrationService(database, tenants, hasher, tokens, clock),
    },
    {
      provide: TenantStateReader,
      inject: [DatabaseClient, ReadLayer],
      useFactory: (database: DatabaseClient, reads: ReadLayer) =>
        new TenantStateReader(database, reads),
    },
    {
      provide: CurrentPrincipalQuery,
      inject: [ReadLayer, TenantStateReader],
      useFactory: (reads: ReadLayer, states: TenantStateReader) =>
        new CurrentPrincipalQuery(reads, states),
    },
    {
      provide: LoginService,
      inject: [DatabaseClient, TenantStateReader, PasswordHasher, AccessTokenService],
      useFactory: (
        database: DatabaseClient,
        states: TenantStateReader,
        hasher: PasswordHasher,
        tokens: AccessTokenService,
      ) => new LoginService(database, states, hasher, tokens),
    },
  ];
}
