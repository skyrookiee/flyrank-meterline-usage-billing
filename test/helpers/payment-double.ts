   
                      
  
                                                                                       
                                                                                      
                                                                                      
       
   

import { DOUBLE_SESSION, DOUBLE_SUBSCRIPTION } from './payment-double-answers';
import { recorded, urlOf, failed, json } from './payment-double-readers';
import type {
  FetchInput,
  FetchInit,
  RecordedPaymentRequest,
  PaymentFault,
} from './payment-double-readers';
export { DOUBLE_SESSION, DOUBLE_SUBSCRIPTION } from './payment-double-answers';
export type {
  FetchInput,
  FetchInit,
  RecordedPaymentRequest,
  PaymentFault,
} from './payment-double-readers';

   
              
  
                                                                                          
                                                                                              
                                                                                       
              
   
export class PaymentDouble {
  #calls = 0;
  readonly #requests: RecordedPaymentRequest[] = [];
  #session: Record<string, unknown> = DOUBLE_SESSION;
  #subscriptions: Record<string, unknown>[] = [DOUBLE_SUBSCRIPTION];
                                                             
  #fault: PaymentFault | null = null;
  #gate: Promise<void> | null = null;
                                 
  #open: (() => void) | null = null;
  #original: typeof globalThis.fetch | null = null;

  get calls(): number {
    return this.#calls;
  }

  get requests(): readonly RecordedPaymentRequest[] {
    return this.#requests;
  }

  get lastRequest(): RecordedPaymentRequest | undefined {
    return this.#requests[this.#requests.length - 1];
  }

     
                                    
    
                                                                                            
                                               
     
  install(): void {
    if (this.#original !== null) {
      return;
    }
    this.#original = globalThis.fetch;
    const scope = globalThis as unknown as { fetch: typeof globalThis.fetch };
    scope.fetch = (input: FetchInput, init?: FetchInit) => this.#answer(input, init);
  }

  restore(): void {
    if (this.#original === null) {
      return;
    }
    const scope = globalThis as unknown as { fetch: typeof globalThis.fetch };
    scope.fetch = this.#original;
    this.#original = null;
  }

     
                                                                                    
    
                                                                                               
                                                                               
     
  handle(input: FetchInput, init?: FetchInit): Promise<Response> {
    return this.#answer(input, init);
  }

  answerSessionWith(payload: Record<string, unknown>): void {
    this.#session = payload;
  }

  answerSubscriptionsWith(payloads: Record<string, unknown>[]): void {
    this.#subscriptions = payloads;
  }

                                                                                         
  failWith(fault: PaymentFault | null): void {
    this.#fault = fault;
  }

                                                           
  hold(): void {
    if (this.#gate !== null) {
      return;
    }
    this.#gate = new Promise<void>((resolve) => {
      this.#open = resolve;
    });
  }

  release(): void {
    this.#open?.();
    this.#gate = null;
    this.#open = null;
  }

  async #answer(input: FetchInput, init?: FetchInit): Promise<Response> {
    this.#calls += 1;
    this.#requests.push(recorded(input, init));

    await this.#awaitRelease(init?.signal);

    const fault = this.#fault;
    if (fault !== null) {
      return failed(fault);
    }

    const url = urlOf(input);
    if (url.endsWith('/v1/checkout/sessions')) {
      return json(this.#session, 200);
    }

    if (url.endsWith('/v1/subscriptions')) {
      return json({ object: 'list', data: this.#subscriptions }, 200);
    }

    const identifier = url.slice(url.lastIndexOf('/') + 1);
    const known = this.#subscriptions.find((item) => item['id'] === identifier);
    if (known === undefined) {
      return json({ error: { message: 'No such subscription.' } }, 404);
    }
    return json(known, 200);
  }

     
                                                                       
    
                                                                                              
                                                                                        
                       
     
  async #awaitRelease(signal: AbortSignal | null | undefined): Promise<void> {
    if (this.#gate === null) {
      return;
    }
    if (signal === undefined || signal === null) {
      await this.#gate;
      return;
    }

    const gate = this.#gate;
    await new Promise<void>((resolve, reject) => {
      const onAbort = (): void => {
        const error = new Error('The payment provider call was given up.');
        error.name = 'AbortError';
        reject(error);
      };

      if (signal.aborted) {
        onAbort();
        return;
      }

      signal.addEventListener('abort', onAbort, { once: true });
      gate.then(resolve, reject).finally(() => {
        signal.removeEventListener('abort', onAbort);
      });
    });
  }
}
