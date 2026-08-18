import { isAddress } from './address';
import { checkPasswordForLogin } from './password-policy';

   
                     
  
                                                                                              
                                                                                       
  
                                                                                               
                                                                                               
                                                                                            
                                                                                              
                                                                    
  
                                                                                          
                             
   

export const LOGIN_FIELDS: readonly string[] = ['email', 'password'];

                                                                    
export interface LoginProblem {
  readonly field: string;
  readonly reason: string;
}

export interface ValidatedLogin {
                                                                                               
  readonly email: string;
                                                   
  readonly password: string;
}

export type LoginValidation =
  | { readonly ok: true; readonly value: ValidatedLogin }
  | { readonly ok: false; readonly problems: readonly LoginProblem[] };

   
                               
  
                                                                                            
                                                                                              
                                             
   
export function validateLoginPayload(payload: unknown): LoginValidation {
  const body = isPlainObject(payload) ? payload : {};
  const problems: LoginProblem[] = [];

  const email = body['email'];
  if (email === undefined) {
    problems.push({ field: 'email', reason: 'The address is required.' });
  } else if (typeof email !== 'string' || !isAddress(email)) {
    problems.push({ field: 'email', reason: 'The address must be a valid email address.' });
  }

  const password = body['password'];
  if (password === undefined) {
    problems.push({ field: 'password', reason: 'The password is required.' });
  } else if (typeof password !== 'string') {
    problems.push({ field: 'password', reason: 'The password must be a string.' });
  } else {
    const refused = checkPasswordForLogin(password);
    if (refused !== undefined) {
      problems.push(refused);
    }
  }

  for (const key of Object.keys(body)) {
    if (!LOGIN_FIELDS.includes(key)) {
      problems.push({ field: key, reason: 'The payload does not declare this field.' });
    }
  }

  if (problems.length > 0) {
    return { ok: false, problems };
  }

  return {
    ok: true,
    value: {
      email: email as string,
      password: password as string,
    },
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
