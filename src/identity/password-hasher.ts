import { hash as argon2Hash, verify as argon2Verify } from 'argon2';
import { ServiceError } from '../errors/service-error';

   
                        
  
                                                                                          
                                                                      
   
export interface HashCost {
  readonly memoryKib: number;
  readonly iterations: number;
  readonly parallelism: number;
}

   
                                                                               
  
                                                                                             
                                                                                           
                                                                                              
                                                                                    
                             
  
                                                                                          
                                                                
   
export class PasswordHasher {
  readonly #cost: HashCost;

  constructor(cost: HashCost) {
    assertPositiveInteger(cost.memoryKib, 'memoryKib');
    assertPositiveInteger(cost.iterations, 'iterations');
    assertPositiveInteger(cost.parallelism, 'parallelism');
    this.#cost = cost;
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
}

                                                     
function assertPositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`The hash cost ${name} must be a positive integer.`);
  }
}
