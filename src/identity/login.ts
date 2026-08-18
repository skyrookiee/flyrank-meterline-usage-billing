import type { Transaction } from '../database/database-client';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn } from '../database/row-mapper';
import { ServiceError } from '../errors/service-error';
import type { AccessTokenService } from './access-token';
import { validateLoginPayload } from './login-payload';
import type { PasswordHasher } from './password-hasher';
import type { RegisteredSubscription, RegisteredTenant, RegisteredUser } from './registration';
import type { TenantStateReader } from './tenant-state';

   
                     
  
                                                                                             
                                                              
  
                                                                                               
                                                                                        
                                                                                              
                                            
   

export type LoginStatement = Pick<Transaction, 'query'>;

export type LoginComparison = Pick<PasswordHasher, 'verify' | 'compareWithDummy'>;

export type LoginTokens = Pick<AccessTokenService, 'issue'>;

const CREDENTIAL_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'email', kind: 'text' },
  { name: 'password_hash', kind: 'text' },
  { name: 'role', kind: 'text' },
] as const satisfies readonly ReadColumn[];

interface Credential {
  readonly id: string;
  readonly tenantId: string;
  readonly email: string;
  readonly credential: string;
  readonly role: string;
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
    private readonly states: TenantStateReader,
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

    const state = await this.states.read(user.tenantId);
    const issued = this.tokens.issue(user.id, user.tenantId, user.role);

    return {
      accessToken: issued.token,
      tokenType: 'Bearer',
      expiresIn: issued.expiresIn,
      user: { id: user.id, email: user.email, role: user.role },
      tenant: { id: state.tenant.id, name: state.tenant.name, slug: state.tenant.slug },
      subscription: state.subscription,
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
}

   
                                                 
  
                                                                                              
                                                                                             
              
   
function invalidCredentials(): ServiceError {
  return new ServiceError('UNAUTHORIZED', 'The credential did not verify.');
}
