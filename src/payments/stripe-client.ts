   
                                                      
  
                                                                                        
                                                                                      
                                                                                         
                                                               
  
                                                                                 
                                    
   

import type { PaymentFault } from './payment-failure';
import { transportFault, readJson } from './payment-transport';
import { encodeStripeForm } from './stripe-form';

export interface StripeClientOptions {
                                                              
  readonly baseUrl: string;
  readonly secretKey: string;
                                                               
  readonly apiVersion: string | undefined;
                                                                            
  readonly timeoutMs: number;
}

export type StripeExchange =
  | { readonly ok: true; readonly status: number; readonly payload: unknown }
  | { readonly ok: false; readonly fault: PaymentFault };

export class StripeClient {
  constructor(private readonly options: StripeClientOptions) {}

     
                                                                                  
    
                                                                                 
                                                                                     
                              
     
  async post(
    path: string,
    fields: Record<string, unknown>,
    idempotencyKey?: string,
  ): Promise<StripeExchange> {
    const form = encodeStripeForm(fields);

    return this.call('POST', path, form.toString(), idempotencyKey);
  }

                                                                                        
  async get(path: string): Promise<StripeExchange> {
    return this.call('GET', path, undefined, undefined);
  }

     
                                    
    
                                                                                      
                                                                                       
                                                                                       
                            
     
  private async call(
    method: string,
    path: string,
    body: string | undefined,
    idempotencyKey: string | undefined,
  ): Promise<StripeExchange> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.options.secretKey}`,
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
    if (this.options.apiVersion !== undefined) {
      headers['Stripe-Version'] = this.options.apiVersion;
    }
    if (idempotencyKey !== undefined) {
      headers['Idempotency-Key'] = idempotencyKey;
    }

    let answer: Response;
    try {
      answer = await fetch(`${this.options.baseUrl}${path}`, {
        method,
        headers,
        ...(body === undefined ? {} : { body }),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch (error) {
      return { ok: false, fault: transportFault(error) };
    }

    const payload = await readJson(answer);

    if (answer.status === 404) {
                                                                                        
                                                                 
      return { ok: true, status: 404, payload };
    }

    if (!answer.ok) {
      return { ok: false, fault: rejectedFault(answer.status, payload) };
    }

    if (payload === null) {
      return {
        ok: false,
        fault: { cause: 'unusable', reason: 'The provider sent an answer that could not be read.' },
      };
    }

    return { ok: true, status: answer.status, payload };
  }
}

   
                                        
  
                                                                                     
                                                                                      
                                  
   
function rejectedFault(status: number, payload: unknown): PaymentFault {
  const message = messageOf(payload);
  return {
    cause: 'rejected',
    reason:
      message === undefined
        ? `The provider refused the request with the status ${status}.`
        : `The provider refused the request with the status ${status}: ${message}`,
  };
}

                                                    
function messageOf(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null) {
    return undefined;
  }
  const error = (payload as { readonly error?: unknown })['error'];
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const message = (error as { readonly message?: unknown })['message'];
  return typeof message === 'string' && message !== '' ? message : undefined;
}
