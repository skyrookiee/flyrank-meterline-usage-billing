import type { Clock } from '../clock';
import type { DatabaseClient, Transaction } from '../database/database-client';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn } from '../database/row-mapper';
import { ServiceError } from '../errors/service-error';
import type { AccessTokenService } from './access-token';
import type { PasswordHasher } from './password-hasher';
import { validateRegistrationPayload } from './registration-payload';
import type { TenantCreator } from './tenant-creation';
import type { Tenant } from './tenant-creation';

   
                            
  
                                                                                          
                                                                                               
                                                                                              
                                                                                       
                   
  
                                                                                            
                                                                                           
                                                                                              
                                                       
   

                                                                                        
const BASE_PLAN_CODE = 'free';

const OWNER_ROLE = 'owner';

const USER_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'email', kind: 'text' },
  { name: 'role', kind: 'text' },
] as const satisfies readonly ReadColumn[];

const SUBSCRIPTION_COLUMNS = [
  { name: 'plan_code', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
  { name: 'cancel_at_period_end', kind: 'boolean' },
] as const satisfies readonly ReadColumn[];

export interface RegisteredUser {
  readonly id: string;
  readonly email: string;
  readonly role: string;
}

export interface RegisteredTenant {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
}

export interface RegisteredSubscription {
  readonly planCode: string;
  readonly status: string;
  readonly currentPeriodStart: string;
  readonly currentPeriodEnd: string;
  readonly cancelAtPeriodEnd: boolean;
}

export interface RegistrationAnswer {
  readonly accessToken: string;
  readonly tokenType: 'Bearer';
  readonly expiresIn: number;
  readonly user: RegisteredUser;
  readonly tenant: RegisteredTenant;
  readonly subscription: RegisteredSubscription;
}

export class RegistrationService {
  constructor(
    private readonly database: DatabaseClient,
    private readonly tenants: TenantCreator,
    private readonly hasher: PasswordHasher,
    private readonly tokens: AccessTokenService,
    private readonly clock: Clock,
  ) {}

  async register(payload: unknown): Promise<RegistrationAnswer> {
    const validation = validateRegistrationPayload(payload);
    if (!validation.ok) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: validation.problems,
      });
    }

    const { email, password, tenantName } = validation.value;

    if (await this.addressTaken(email)) {
      throw userExists();
    }

    const credential = await this.hasher.hash(password);
    const startedAt = this.clock.now();

    const created = await this.write(tenantName, email, credential, startedAt);
    const issued = this.tokens.issue(created.user.id, created.tenant.id, created.user.role);

    return {
      accessToken: issued.token,
      tokenType: 'Bearer',
      expiresIn: issued.expiresIn,
      user: created.user,
      tenant: {
        id: created.tenant.id,
        name: created.tenant.name,
        slug: created.tenant.slug,
      },
      subscription: created.subscription,
    };
  }

     
                                                 
    
                                                                                             
                                                                                        
     
  private async write(
    tenantName: string,
    email: string,
    credential: string,
    startedAt: Date,
  ): Promise<{
    tenant: Tenant;
    user: RegisteredUser;
    subscription: RegisteredSubscription;
  }> {
    try {
      return await this.database.transaction(async (tx) => {
        const tenant = await this.tenants.create(tenantName, tx);
        const user = await this.insertUser(tx, tenant.id, email, credential);
        const subscription = await this.insertSubscription(tx, tenant.id, startedAt);
        return { tenant, user, subscription };
      });
    } catch (error) {
      if (error instanceof ServiceError) {
        throw error;
      }
      throw new ServiceError('INTERNAL_ERROR', 'The registration could not be completed.');
    }
  }

  private async insertUser(
    tx: Transaction,
    tenantId: string,
    email: string,
    credential: string,
  ): Promise<RegisteredUser> {
    try {
      const answer = await tx.query(
        `INSERT INTO users (tenant_id, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, email, role`,
        [tenantId, email, credential, OWNER_ROLE],
      );

      const row = answer.rows[0];
      if (row === undefined) {
        throw new ServiceError('INTERNAL_ERROR', 'The registration could not be completed.');
      }

      return mapRow(row, USER_COLUMNS, (values) => ({
        id: values.id,
        email: values.email,
        role: values.role,
      }));
    } catch (error) {
                                                                                          
                                                                           
      if (isEmailTaken(error)) {
        throw userExists();
      }
      throw error;
    }
  }

  private async insertSubscription(
    tx: Transaction,
    tenantId: string,
    startedAt: Date,
  ): Promise<RegisteredSubscription> {
    const answer = await tx.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, $2, 'active', $3, $4)
       RETURNING plan_code, status, current_period_start, current_period_end, cancel_at_period_end`,
      [tenantId, BASE_PLAN_CODE, startedAt, oneMonthLater(startedAt)],
    );

    const row = answer.rows[0];
    if (row === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The registration could not be completed.');
    }

    return mapRow(row, SUBSCRIPTION_COLUMNS, (values) => ({
      planCode: values.plan_code,
      status: values.status,
      currentPeriodStart: values.current_period_start.toISOString(),
      currentPeriodEnd: values.current_period_end.toISOString(),
      cancelAtPeriodEnd: values.cancel_at_period_end,
    }));
  }

                                                
  private async addressTaken(email: string): Promise<boolean> {
    const answer = await this.database.query('SELECT 1 FROM users WHERE email = $1', [email]);
    return answer.rowCount > 0;
  }
}

                                                                                        
function userExists(): ServiceError {
  return new ServiceError('USER_EXISTS', 'That address is already registered.');
}

                                                                                
function isEmailTaken(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const failure = error as { code?: unknown; constraint?: unknown };
  return failure.code === '23505' && failure.constraint === 'users_email_key';
}

                                                                                    
function oneMonthLater(from: Date): Date {
  const year = from.getUTCFullYear();
  const month = from.getUTCMonth();
  const day = from.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 2, 0)).getUTCDate();

  return new Date(
    Date.UTC(
      year,
      month + 1,
      Math.min(day, lastDay),
      from.getUTCHours(),
      from.getUTCMinutes(),
      from.getUTCSeconds(),
      from.getUTCMilliseconds(),
    ),
  );
}
