import type { Request } from 'express';
import { invalidToken } from './access-token';
import type { UserRole, VerifiedToken } from './access-token';

   
                 
  
                                                                                              
                                                                                             
                                                                                           
                                                                                 
  
                                                                                              
                           
   

export interface Principal {
  readonly userId: string;
  readonly tenantId: string;
  readonly role: UserRole;
                                                                      
  readonly issuedAt: number;
                                                                   
  readonly expiresAt: number;
}

                                                                 
export interface RequestWithPrincipal extends Request {
  principal?: Principal;
}

   
                                     
  
                                                                                             
                                                             
   
export function principalOfToken(token: VerifiedToken): Principal {
  return {
    userId: token.sub,
    tenantId: token.tid,
    role: token.role,
    issuedAt: token.iat,
    expiresAt: token.exp,
  };
}

                                                                                            
export function attachPrincipal(request: Request, principal: Principal): void {
  (request as RequestWithPrincipal).principal = principal;
}

   
                                              
  
                                                                                              
                                                                
   
export function principalOf(request: Request): Principal {
  const principal = (request as RequestWithPrincipal).principal;
  if (principal === undefined) {
    throw invalidToken();
  }
  return principal;
}
