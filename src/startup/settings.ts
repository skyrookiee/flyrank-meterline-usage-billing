   
                                  
  
                                                                                        
                                                                                         
                                                                                     
                                                                        
   

                                                                                            
export const POSTGRES_MAJOR = '16';

export const APPLICATION_DIRECTORY = '/app';
export const APPLICATION_ENTRY = `${APPLICATION_DIRECTORY}/dist/main.js`;
export const SCHEMA_ENTRY = `${APPLICATION_DIRECTORY}/dist/startup/schema-main.js`;
export const MIGRATIONS_DIRECTORY = `${APPLICATION_DIRECTORY}/db/migrations`;

export const POSTGRES_SYSTEM_USER = 'postgres';

export const APPLICATION_USER = 'meterline';

   
                                                                                
  
                                                                                     
                           
   
export const DRAIN_MARGIN_MS = 1_000;

export interface StartupSettings {
  readonly dataDirectory: string;
                                              
  readonly binaryDirectory: string;
  readonly databaseName: string;
                                         
  readonly databaseUser: string;
                                                                                        
  readonly databasePassword: string;
  readonly databaseUrl: string;
  readonly migrationsDirectory: string;
  readonly applicationPort: number;
  readonly drainTimeoutMs: number;
}

                                                             
export class SettingsRefused extends Error {
  constructor(readonly variable: string) {
    super(`${variable} is not set, so the container cannot start.`);
    this.name = 'SettingsRefused';
  }
}

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (value === undefined || value === '') {
    throw new SettingsRefused(name);
  }
  return value;
}

                                                                                
export function readSettings(env: NodeJS.ProcessEnv): StartupSettings {
  const databaseName = required(env, 'POSTGRES_DB');
  const databaseUser = required(env, 'POSTGRES_USER');
  if (!IDENTIFIER.test(databaseName)) {
    throw new SettingsRefused('POSTGRES_DB');
  }
  if (!IDENTIFIER.test(databaseUser)) {
    throw new SettingsRefused('POSTGRES_USER');
  }

  const drainTimeoutMs = Number(env.SHUTDOWN_TIMEOUT_MS ?? '10000');
  const databasePassword = required(env, 'POSTGRES_PASSWORD');

  return {
    dataDirectory: required(env, 'PGDATA'),
    binaryDirectory: required(env, 'PGBIN'),
    databaseName,
    databaseUser,
    databasePassword,
                                                                                     
                                                                                
    databaseUrl: `postgresql://${databaseUser}:${databasePassword}@127.0.0.1:5432/${databaseName}`,
    migrationsDirectory: env.MIGRATIONS_DIR ?? MIGRATIONS_DIRECTORY,
    applicationPort: Number(env.PORT ?? '3200'),
    drainTimeoutMs: (Number.isFinite(drainTimeoutMs) ? drainTimeoutMs : 10_000) + DRAIN_MARGIN_MS,
  };
}
