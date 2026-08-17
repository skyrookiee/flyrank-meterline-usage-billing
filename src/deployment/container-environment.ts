   
                                      
  
                                                                                             
                                                                                       
                                                                                            
                                                                                           
                                                
   

export const CONTAINER_LOOPBACK = '127.0.0.1';

export const CONTAINER_DATABASE_PORT = 5432;

                                                                             
export const DEFAULT_APPLICATION_PORT = '3200';

                                                                                  
export const DEFAULT_DATABASE_NAME = 'meterline';
export const DEFAULT_DATABASE_USER = 'meterline';

                                                                                        
const RESERVED_IN_A_URL = /[@:/?#[\]%\s]/;

export interface ContainerEnvironment {
  readonly values: Readonly<Record<string, string>>;
  readonly databaseUrl: string;
  readonly webhookTargetUrl: string;
}

                                                                                
export class ContainerEnvironmentRefused extends Error {
  constructor(
    readonly variable: string,
    readonly reason: string,
  ) {
    super(`${variable} ${reason}`);
    this.name = 'ContainerEnvironmentRefused';
  }
}

   
                                                    
  
                                                                                          
                                                            
   
export function resolveContainerEnvironment(operator: NodeJS.ProcessEnv): ContainerEnvironment {
  const values: Record<string, string> = {};
  for (const [name, value] of Object.entries(operator)) {
    if (value !== undefined) {
      values[name] = value;
    }
  }

  const password = values.POSTGRES_PASSWORD;
  if (password === undefined || password.trim() === '') {
    throw new ContainerEnvironmentRefused(
      'POSTGRES_PASSWORD',
      'is not set, so the container cannot start.',
    );
  }
  if (RESERVED_IN_A_URL.test(password)) {
    throw new ContainerEnvironmentRefused(
      'POSTGRES_PASSWORD',
      'holds a character that is reserved in a URL, so the connection string would be broken.',
    );
  }

  const user = values.POSTGRES_USER ?? DEFAULT_DATABASE_USER;
  const database = values.POSTGRES_DB ?? DEFAULT_DATABASE_NAME;
  const port = values.PORT ?? DEFAULT_APPLICATION_PORT;

  const databaseUrl = `postgresql://${user}:${password}@${CONTAINER_LOOPBACK}:${CONTAINER_DATABASE_PORT}/${database}`;
  const webhookTargetUrl = `http://${CONTAINER_LOOPBACK}:${port}/v1/webhooks/stripe`;

  values.DATABASE_URL = databaseUrl;
  values.WEBHOOK_TARGET_URL = webhookTargetUrl;

  return { values, databaseUrl, webhookTargetUrl };
}
