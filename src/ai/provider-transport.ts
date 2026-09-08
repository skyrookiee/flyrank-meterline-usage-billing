   
                                                      
  
                                                                                        
                                                                                     
   

import type { ProviderFault } from './failure-taxonomy';
import { isRecord, textOf, readJson } from './provider-envelope';

   
                                                                  
  
                                                                                             
                                                                                          
                                                                       
   
export function transportFault(error: unknown): ProviderFault {
  if (isTimeout(error)) {
    return { kind: 'timeout' };
  }
  const code = isRecord(error) && isRecord(error['cause']) ? textOf(error['cause']['code']) : null;
  if (code === 'ECONNREFUSED') {
    return { kind: 'refused' };
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return { kind: 'unresolvable' };
  }
  return { kind: 'handshake' };
}

   
                                                                   
  
                                                                                          
                                                                                             
                  
   
export async function errorEnvelopeOf(answer: Response): Promise<string | null> {
  const payload = await readJson(answer);
  if (!isRecord(payload)) {
    return null;
  }
  const error = payload['error'];
  if (!isRecord(error)) {
    return null;
  }
  return textOf(error['code']) ?? textOf(error['type']);
}

                                                              
export function isTimeout(error: unknown): boolean {
  return isRecord(error) && (error['name'] === 'TimeoutError' || error['name'] === 'AbortError');
}
