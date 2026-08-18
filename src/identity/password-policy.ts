import { ServiceError } from '../errors/service-error';

   
                       
  
                                                                                              
                                                                                             
                                                                                            
                                                                                                
                                                                                               
                                  
  
                                                                                              
                                                                                          
                                    
   

export const PASSWORD_MIN_LENGTH = 12;

export const PASSWORD_MAX_LENGTH = 200;

   
                                                    
  
                                                                                                
                                                                                            
                                   
  
                                                                                               
                                                                                          
                                        
   
export const COMMON_PASSWORDS: readonly string[] = [
  'password1234',
  '123456789012',
  'qwertyuiop12',
  'qwertyuiop123',
  'letmeinplease',
  'iloveyou12345',
  'administrator',
  'administrator1',
  'welcomeonboard',
  'changemeonboard',
  'correcthorseb',
  'football1234',
  'baseball1234',
  'sunshine12345',
  'trustno12345',
  'superman1234',
];

                                                                       
export interface PasswordProblem {
  readonly field: 'password';
  readonly reason: string;
}

   
                               
  
                                                                                                
                                                                                              
                                                        
   
export function checkPasswordForCreation(password: string): PasswordProblem | undefined {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    return {
      field: 'password',
      reason: `The password must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters long.`,
    };
  }

  if (isCommon(password)) {
    return {
      field: 'password',
      reason: 'The password is one of the most common passwords and cannot be used.',
    };
  }

  return undefined;
}

   
                                
  
                                                                                           
                                                                                            
                                                                         
   
export function checkPasswordForLogin(password: string | undefined): PasswordProblem | undefined {
  if (password === undefined) {
    return { field: 'password', reason: 'The password is required.' };
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    return {
      field: 'password',
      reason: `The password must not be longer than ${PASSWORD_MAX_LENGTH} characters.`,
    };
  }

  return undefined;
}

                                                                                         
function isCommon(password: string): boolean {
  const candidate = password.toLowerCase();
  return COMMON_PASSWORDS.some((listed) => listed.toLowerCase() === candidate);
}

   
                                                                           
  
                                                                                         
                                                                                     
   
export function passwordRefusal(problem: PasswordProblem): ServiceError {
  return new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
    fields: [{ field: problem.field, reason: problem.reason }],
  });
}
