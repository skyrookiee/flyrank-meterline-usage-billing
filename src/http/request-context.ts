import { AsyncLocalStorage } from 'node:async_hooks';
import type { ErrorCode } from '../errors/catalogue';

   
                       
  
                                                                                      
                                                                                     
                                                                                         
                                                                             
   

export const REQUEST_ID_HEADER = 'X-Request-Id';

export interface RequestContext {
  readonly requestId: string;
  errorCode: ErrorCode | undefined;
  detail: string | undefined;
  idempotencyKey: string | undefined;
  fingerprint: string | undefined;
}

const contexts = new AsyncLocalStorage<RequestContext>();

export function createRequestContext(requestId: string): RequestContext {
  return {
    requestId,
    errorCode: undefined,
    detail: undefined,
    idempotencyKey: undefined,
    fingerprint: undefined,
  };
}

export function runWithRequest<T>(context: RequestContext, callback: () => T): T {
  return contexts.run(context, callback);
}

                                                                   
export function currentRequestContext(): RequestContext | undefined {
  return contexts.getStore();
}
