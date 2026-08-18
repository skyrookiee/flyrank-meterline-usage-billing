import { checkPasswordForCreation } from './password-policy';
import { checkTenantName } from './tenant-identifier';

   
                            
  
                                                                                                
                                                                                              
                                                                                       
  
                                                                                              
                                
   

export const REGISTRATION_FIELDS: readonly string[] = ['email', 'password', 'tenantName'];

                                                                    
export interface RegistrationProblem {
  readonly field: string;
  readonly reason: string;
}

export interface ValidatedRegistration {
  readonly email: string;
                                                   
  readonly password: string;
  readonly tenantName: string;
}

export type RegistrationValidation =
  | { readonly ok: true; readonly value: ValidatedRegistration }
  | { readonly ok: false; readonly problems: readonly RegistrationProblem[] };

   
                           
  
                                                                                            
                                                                                             
                                                              
   
const ADDRESS = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

   
                                      
  
                                                                                       
                                                                                               
                                                                        
   
export function validateRegistrationPayload(payload: unknown): RegistrationValidation {
  const body = isPlainObject(payload) ? payload : {};
  const problems: RegistrationProblem[] = [];

  const email = body['email'];
  if (email === undefined) {
    problems.push({ field: 'email', reason: 'The address is required.' });
  } else if (typeof email !== 'string' || !ADDRESS.test(email)) {
    problems.push({ field: 'email', reason: 'The address must be a valid email address.' });
  }

  const password = body['password'];
  if (password === undefined) {
    problems.push({ field: 'password', reason: 'The password is required.' });
  } else if (typeof password !== 'string') {
    problems.push({ field: 'password', reason: 'The password must be a string.' });
  } else {
    const refused = checkPasswordForCreation(password);
    if (refused !== undefined) {
      problems.push(refused);
    }
  }

  const tenantName = body['tenantName'];
  if (tenantName === undefined) {
    problems.push({ field: 'tenantName', reason: 'The tenant name is required.' });
  } else if (typeof tenantName !== 'string') {
    problems.push({ field: 'tenantName', reason: 'The tenant name must be a string.' });
  } else {
    const refused = checkTenantName(tenantName);
    if (refused !== undefined) {
      problems.push(refused);
    }
  }

  for (const key of Object.keys(body)) {
    if (!REGISTRATION_FIELDS.includes(key)) {
      problems.push({ field: key, reason: 'The payload does not declare this field.' });
    }
  }

  if (problems.length > 0) {
    return { ok: false, problems };
  }

  return {
    ok: true,
    value: {
      email: (email as string).toLowerCase(),
      password: password as string,
      tenantName: (tenantName as string).trim(),
    },
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
