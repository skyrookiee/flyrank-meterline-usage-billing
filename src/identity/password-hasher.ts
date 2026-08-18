import { hash as argon2Hash, verify as argon2Verify } from 'argon2';
import { ServiceError } from '../errors/service-error';
import { PASSWORD_MAX_LENGTH } from './password-policy';

   
                        
  
                                                                                          
                                                                      
   
export interface HashCost {
  readonly memoryKib: number;
  readonly iterations: number;
  readonly parallelism: number;
}

   
                                                   
  
                                                                                              
                                                                                             
                                                                                   
   
export const DUMMY_PLAINTEXT = `meterline-dummy-credential-${'x'.repeat(PASSWORD_MAX_LENGTH)}`;

   
                                                                               
  
                                                                                             
                                                                                           
                                                                                              
                                                                                    
                             
  
                                                                                          
                                                                
   
export class PasswordHasher {
  readonly #cost: HashCost;

                                                                        
  readonly #dummy: Promise<string>;

  constructor(cost: HashCost) {
    assertPositiveInteger(cost.memoryKib, 'memoryKib');
    assertPositiveInteger(cost.iterations, 'iterations');
    assertPositiveInteger(cost.parallelism, 'parallelism');
    this.#cost = cost;
                                                                                               
                                                                                           
    this.#dummy = this.hash(DUMMY_PLAINTEXT);
                                                                                              
                                                           
    void this.#dummy.catch(() => undefined);
  }

  async hash(password: string): Promise<string> {
    try {
      return await argon2Hash(password, {
        memoryCost: this.#cost.memoryKib,
        timeCost: this.#cost.iterations,
        parallelism: this.#cost.parallelism,
      });
    } catch {
                                                                                           
                                                                                      
      throw new ServiceError('INTERNAL_ERROR', 'The credential could not be created.');
    }
  }

     
                                                    
    
                                                                                           
                                                                                      
                                                                                              
                                                                                          
                         
     
  async verify(stored: string, password: string): Promise<boolean> {
    try {
      return await argon2Verify(stored, password);
    } catch {
      return false;
    }
  }

     
                                                   
    
                                                                                           
                                                                                              
                                                                    
     
  async compareWithDummy(password: string): Promise<void> {
    await this.verify(await this.#dummy, password);
  }
}

                                                     
function assertPositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`The hash cost ${name} must be a positive integer.`);
  }
}
