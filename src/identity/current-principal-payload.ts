import { UNDECLARED_FIELD_REASON, isPlainObject, undeclaredFields } from '../http/payload';
   
                                 
  
                                                                                              
                                                                                             
                                                                                             
                                                                 
  
                                                                                               
   

                                                                    
export interface CurrentPrincipalProblem {
  readonly field: string;
  readonly reason: string;
}

export type CurrentPrincipalValidation =
  | { readonly ok: true }
  | { readonly ok: false; readonly problems: readonly CurrentPrincipalProblem[] };

   
                                           
  
                                                                                             
                                                            
   
export function validateCurrentPrincipalPayload(payload: unknown): CurrentPrincipalValidation {
  const body = isPlainObject(payload) ? payload : {};
  const problems = undeclaredFields(body).map((field) => ({
    field,
    reason: UNDECLARED_FIELD_REASON,
  }));

  if (problems.length > 0) {
    return { ok: false, problems };
  }

  return { ok: true };
}
