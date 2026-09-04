import { SYSTEM_CLOCK } from '../clock';
import type { ServiceConfiguration } from '../config/configuration';
import { validateConfiguration } from '../config/validate';
import { DatabaseClient } from '../database/database-client';
import { ServiceError } from '../errors/service-error';
import { AccessTokenService } from '../identity/access-token';
import { LoginService } from '../identity/login';
import { PasswordHasher } from '../identity/password-hasher';
import { RegistrationService } from '../identity/registration';
import { TenantStateReader } from '../identity/tenant-state';
import { TenantCreator } from '../identity/tenant-creation';
import { ReadLayer } from '../database/read-layer';

   
                               
  
                                                                                                
                                                                                                
                                                                                   
  
                                                                                             
                                                                                           
                                           
   

export const DEMO_ADDRESS = 'demo.owner@example.com';

export const DEMO_TENANT_NAME = 'Meterline Demo';

export const DEMO_PASSWORD = 'meterline-demo-owner-2026';

                                                             
export interface SeedOutcome {
  readonly created: boolean;
  readonly address: string;
  readonly password: string;
  readonly accessToken: string;
                                                      
  readonly tenantSlug: string;
}

   
                                                                                              
  
                                                                                           
                                                                                                 
   
export async function seedDemoData(
  configuration: ServiceConfiguration,
  database: DatabaseClient,
): Promise<SeedOutcome> {
  const hasher = new PasswordHasher({
    memoryKib: configuration.argon2MemoryKib,
    iterations: configuration.argon2Iterations,
    parallelism: configuration.argon2Parallelism,
  });
  const tokens = new AccessTokenService(
    configuration.jwtSecret.value(),
    configuration.sessionTtlHours * 60 * 60,
    SYSTEM_CLOCK,
  );
  const reads = new ReadLayer(database);
  const registration = new RegistrationService(
    database,
    new TenantCreator(database),
    hasher,
    tokens,
    SYSTEM_CLOCK,
  );
  const payload = {
    email: DEMO_ADDRESS,
    password: DEMO_PASSWORD,
    tenantName: DEMO_TENANT_NAME,
  };

  try {
    const answer = await registration.register(payload);
    return {
      created: true,
      address: DEMO_ADDRESS,
      password: DEMO_PASSWORD,
      accessToken: answer.accessToken,
      tenantSlug: answer.tenant.slug,
    };
  } catch (error) {
    if (!(error instanceof ServiceError) || error.code !== 'USER_EXISTS') {
      throw error;
    }
  }

  const login = new LoginService(database, new TenantStateReader(database, reads), hasher, tokens);
  const answer = await login.login({ email: DEMO_ADDRESS, password: DEMO_PASSWORD });
  return {
    created: false,
    address: DEMO_ADDRESS,
    password: DEMO_PASSWORD,
    accessToken: answer.accessToken,
    tenantSlug: answer.tenant.slug,
  };
}

                                                                                           
async function main(): Promise<number> {
  const configuration = validateConfiguration(process.env);
  if (!configuration.ok) {
    for (const problem of configuration.problems) {
      process.stderr.write(`- ${problem.variable}: ${problem.reason}\n`);
    }
    return 1;
  }

  const client = new DatabaseClient({
    url: configuration.config.databaseUrl.value(),
    maxConnections: 2,
    statementTimeoutMs: configuration.config.databaseStatementTimeoutMs,
  });

  try {
    const outcome = await seedDemoData(configuration.config, client);
    process.stdout.write(`the demo account was ${outcome.created ? 'created' : 'already there'}\n`);
    process.stdout.write(`address:     ${outcome.address}\n`);
    process.stdout.write(`password:    ${outcome.password}\n`);
    process.stdout.write(`tenant:      ${outcome.tenantSlug}\n`);
    process.stdout.write(`accessToken: ${outcome.accessToken}\n`);
    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  } finally {
    await client.close().catch(() => undefined);
  }
}

if (require.main === module) {
  void main().then((code) => {
    process.exitCode = code;
  });
}
