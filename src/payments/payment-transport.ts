   
                                                              
  
                                                                                        
                                                                                     
   

import type { PaymentFault } from './payment-failure';
import { isRecord } from './payment-envelope';

   
                                                                  
  
                                                                                            
                                
   
export function transportFault(error: unknown): PaymentFault {
  if (isTimeout(error)) {
    return { cause: 'timeout', reason: 'The provider did not answer within the deadline.' };
  }
  return { cause: 'unreachable', reason: 'The provider could not be reached.' };
}

                                                                        
export async function readJson(answer: Response): Promise<unknown> {
  try {
    const text = await answer.text();
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return null;
  }
}

                                                               
export function isTimeout(error: unknown): boolean {
  return isRecord(error) && (error['name'] === 'TimeoutError' || error['name'] === 'AbortError');
}
