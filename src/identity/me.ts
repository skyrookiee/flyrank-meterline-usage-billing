import type { ReadColumn } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';
import type { VerifiedToken } from './access-token';
import type { RegisteredSubscription, RegisteredUser } from './registration';
import type { TenantRow, TenantStateReader } from './tenant-state';

   
                                             
  
                                                                                        
                                                                                             
                                     
   

export interface MeAnswer {
  readonly user: RegisteredUser;
  readonly tenant: TenantRow;
  readonly subscription: RegisteredSubscription;
}

                                                                                  
const USER_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'email', kind: 'text' },
  { name: 'role', kind: 'text' },
] as const satisfies readonly ReadColumn[];

export class MeService {
  constructor(
    private readonly reads: Pick<ReadLayer, 'list'>,
    private readonly states: TenantStateReader,
  ) {}

  async describe(claims: VerifiedToken): Promise<MeAnswer> {
    const user = await this.readUser(claims.tid, claims.sub);
    const state = await this.states.read(claims.tid);

    return { user, tenant: state.tenant, subscription: state.subscription };
  }

     
                                                
    
                                                                                              
     
  private async readUser(tenantId: string, userId: string): Promise<RegisteredUser> {
    const users = await this.reads.list(tenantId, 'users', USER_COLUMNS, (values) => ({
      id: values.id,
      email: values.email,
      role: values.role,
    }));

    const user = users.find((candidate) => candidate.id === userId);
    if (user === undefined) {
      throw new ServiceError('NOT_FOUND', 'The requested resource does not exist.');
    }

    return user;
  }
}
