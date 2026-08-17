import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

   
                       
  
                                                                                      
                                                                                     
                                       
   

export const REQUEST_ID_HEADER = 'X-Request-Id';

const requestIds = new AsyncLocalStorage<string>();

export function generateRequestId(): string {
  return randomUUID();
}

export function runWithRequestId<T>(requestId: string, callback: () => T): T {
  return requestIds.run(requestId, callback);
}

export function currentRequestId(): string {
  return requestIds.getStore() ?? generateRequestId();
}
