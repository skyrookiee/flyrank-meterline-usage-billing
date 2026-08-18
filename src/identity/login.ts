import type { Transaction } from '../database/database-client';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';
import type { AccessTokenService } from './access-token';
import { validateLoginPayload } from './login-payload';
import type { PasswordHasher } from './password-hasher';
import type { RegisteredSubscription, RegisteredTenant, RegisteredUser } from './registration';

   
                     
  
                                                                                             
                                                              
  
                                                                                               
                                                                                        
                                                                                              
                                            
   

export type LoginStatement = Pick<Transaction, 'query'>;

export type LoginComparison = Pick<PasswordHasher, 'verify' | 'compareWithDummy'>;

export type LoginTokens = Pick<AccessTokenService, 'issue'>;

                                                                        
export type LoginRows = Pick<ReadLayer, 'list'>;

const CREDENTIAL_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'email', kind: 'text' },
  { name: 'password_hash', kind: 'text' },
  { name: 'role', kind: 'text' },
] as const satisfies readonly ReadColumn[];

const TENANT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'name', kind: 'text' },
  { name: 'slug', kind: 'text' },
] as const satisfies readonly ReadColumn[];

const SUBSCRIPTION_COLUMNS = [
  { name: 'plan_code', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
  { name: 'cancel_at_period_end', kind: 'boolean' },
] as const satisfies readonly ReadColumn[];

interface Credential {
  readonly id: string;
  readonly tenantId: string;
  readonly email: string;
  readonly credential: string;
  readonly role: string;
}

interface Tenant {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
}

   
                    
  
                                                                                              
                                                                                 
   
export interface LoginAnswer {
  readonly accessToken: string;
  readonly tokenType: 'Bearer';
  readonly expiresIn: number;
  readonly user: RegisteredUser;
  readonly tenant: RegisteredTenant;
  readonly subscription: RegisteredSubscription;
}

export class LoginService {
  constructor(
    private readonly database: LoginStatement,
    private readonly reads: LoginRows,
    private readonly hasher: LoginComparison,
    private readonly tokens: LoginTokens,
  ) {}

  async login(payload: unknown): Promise<LoginAnswer> {
    const validation = validateLoginPayload(payload);
    if (!validation.ok) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: validation.problems,
      });
    }

    const { email, password } = validation.value;
    const user = await this.findUser(email);

    if (user === undefined) {
                                                                                            
                                                                                             
                                                          
      await this.hasher.compareWithDummy(password);
      throw invalidCredentials();
    }

    if (!(await this.hasher.verify(user.credential, password))) {
      throw invalidCredentials();
    }

    const tenant = await this.readTenant(user.tenantId);
    const subscription = await this.readSubscription(user.tenantId);
    const issued = this.tokens.issue(user.id, user.tenantId, user.role);

    return {
      accessToken: issued.token,
      tokenType: 'Bearer',
      expiresIn: issued.expiresIn,
      user: { id: user.id, email: user.email, role: user.role },
      tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug },
      subscription,
    };
  }

     
                                   
    
                                                                                             
                                                                                  
     
  private async findUser(email: string): Promise<Credential | undefined> {
    const answer = await this.database.query(
      `SELECT id, tenant_id, email, password_hash, role
       FROM users
       WHERE email = $1`,
      [email],
    );

    const row = answer.rows[0];
    if (row === undefined) {
      return undefined;
    }

    return mapRow(row, CREDENTIAL_COLUMNS, (values) => ({
      id: values.id,
      tenantId: values.tenant_id,
      email: values.email,
      credential: values.password_hash,
      role: values.role,
    }));
  }

                                                                                          
  private async readTenant(tenantId: string): Promise<Tenant> {
    const answer = await this.database.query('SELECT id, name, slug FROM tenants WHERE id = $1', [
      tenantId,
    ]);

    const row = answer.rows[0];
    if (row === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The login could not be completed.');
    }

    return mapRow(row, TENANT_COLUMNS, (values) => ({
      id: values.id,
      name: values.name,
      slug: values.slug,
    }));
  }

                                                                                                  
  private async readSubscription(tenantId: string): Promise<RegisteredSubscription> {
    const rows = await this.reads.list(
      tenantId,
      'subscriptions',
      SUBSCRIPTION_COLUMNS,
      (values) => ({
        planCode: values.plan_code,
        status: values.status,
        currentPeriodStart: values.current_period_start.toISOString(),
        currentPeriodEnd: values.current_period_end.toISOString(),
        cancelAtPeriodEnd: values.cancel_at_period_end,
      }),
    );

    const subscription = rows[0];
    if (subscription === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The login could not be completed.');
    }

    return subscription;
  }
}

   
                                                 
  
                                                                                              
                                                                                             
              
   
function invalidCredentials(): ServiceError {
  return new ServiceError('UNAUTHORIZED', 'The credential did not verify.');
}
