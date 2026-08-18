import { ServiceError } from '../errors/service-error';

   
                              
  
                                                                                               
                                                                                               
                                                                                            
                   
  
                                                                                              
                                                                                             
                                                                                              
               
  
                                                                                         
   

export const TENANT_NAME_MIN_LENGTH = 2;

export const TENANT_NAME_MAX_LENGTH = 120;

                                                                                          
export const TENANT_IDENTIFIER_MAX_LENGTH = 60;

                                                                         
export interface TenantNameProblem {
  readonly field: 'tenantName';
  readonly reason: string;
}

   
                                                        
  
                                                                                               
                                                                                                
                                                                                         
                    
  
                                                                                              
                                                                                               
                                                                                             
                                                                                  
  
                                                                                           
                                                                                           
   
export function deriveTenantIdentifier(displayName: string): string | undefined {
  const base = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '')
    .slice(0, TENANT_IDENTIFIER_MAX_LENGTH)
    .replace(/-+$/, '');

  return base === '' ? undefined : base;
}

   
                                        
  
                                                                                              
                                                     
   
export function checkTenantName(displayName: string): TenantNameProblem | undefined {
  const length = displayName.trim().length;

  if (length < TENANT_NAME_MIN_LENGTH || length > TENANT_NAME_MAX_LENGTH) {
    return {
      field: 'tenantName',
      reason: `The tenant name must be between ${TENANT_NAME_MIN_LENGTH} and ${TENANT_NAME_MAX_LENGTH} characters long.`,
    };
  }

  return undefined;
}

   
                                                                    
  
                                                                                              
          
   
export function tenantNameRefusal(problem: TenantNameProblem): ServiceError {
  return new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
    fields: [{ field: problem.field, reason: problem.reason }],
  });
}
