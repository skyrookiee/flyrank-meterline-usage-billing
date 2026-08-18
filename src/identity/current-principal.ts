import type { ReadColumn } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';
import { validateCurrentPrincipalPayload } from './current-principal-payload';
import type { Principal } from './principal';
import type { RegisteredSubscription, RegisteredUser } from './registration';
import type { TenantRow, TenantStateReader } from './tenant-state';

   
                               
  
                                                                                        
                                                                                          
                                                                                               
             
  
                                                                                               
                                                                                         
                                                          
   

export interface CurrentPrincipalAnswer {
                                                                       
  readonly principal: Principal;
  readonly user: RegisteredUser;
  readonly tenant: TenantRow;
  readonly subscription: RegisteredSubscription;
}

                                                                                 
export type CurrentPrincipalBody = Omit<CurrentPrincipalAnswer, 'principal'>;

                                                                                  
export const CURRENT_PRINCIPAL_USER_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'email', kind: 'text' },
  { name: 'role', kind: 'text' },
] as const satisfies readonly ReadColumn[];

export class CurrentPrincipalQuery {
  constructor(
    private readonly reads: Pick<ReadLayer, 'list'>,
    private readonly states: TenantStateReader,
  ) {}

  async read(principal: Principal, payload: unknown): Promise<CurrentPrincipalAnswer> {
    const validation = validateCurrentPrincipalPayload(payload);
    if (!validation.ok) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: validation.problems,
      });
    }

    const user = await this.readUser(principal.tenantId, principal.userId);
    const state = await this.states.read(principal.tenantId);

    return { principal, user, tenant: state.tenant, subscription: state.subscription };
  }

     
                                                
    
                                                                                              
                                                                                           
                                                                                            
                                               
     
  private async readUser(tenantId: string, userId: string): Promise<RegisteredUser> {
    const users = await this.reads.list(
      tenantId,
      'users',
      CURRENT_PRINCIPAL_USER_COLUMNS,
      (values) => ({
        id: values.id,
        email: values.email,
        role: values.role,
      }),
    );

    const user = users.find((candidate) => candidate.id === userId);
    if (user === undefined) {
      throw new ServiceError('NOT_FOUND', 'The requested resource does not exist.');
    }

    return user;
  }
}
