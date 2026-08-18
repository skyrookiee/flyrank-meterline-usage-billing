   
                                 
  
                                                                                              
                                                                                             
                                                                                             
                                                                 
  
                                                                                               
   

                                                                    
export interface CurrentPrincipalProblem {
  readonly field: string;
  readonly reason: string;
}

export type CurrentPrincipalValidation =
  | { readonly ok: true }
  | { readonly ok: false; readonly problems: readonly CurrentPrincipalProblem[] };

   
                                           
  
                                                                                             
                                                            
   
export function validateCurrentPrincipalPayload(payload: unknown): CurrentPrincipalValidation {
  const body = isPlainObject(payload) ? payload : {};
  const problems = Object.keys(body).map((field) => ({
    field,
    reason: 'The payload does not declare this field.',
  }));

  if (problems.length > 0) {
    return { ok: false, problems };
  }

  return { ok: true };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
