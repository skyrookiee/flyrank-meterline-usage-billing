   
                       
  
                                                                                       
                                                                                      
                                                                                     
                
   

import { responsesPayload, chatPayload } from './provider-double-payloads';
import { recorded, urlOf, failed } from './provider-double-readers';
import type {
  FetchInput,
  FetchInit,
  RecordedProviderRequest,
  ProviderFault,
} from './provider-double-readers';
export {
  DOUBLE_CONTENT,
  DOUBLE_MODEL,
  DOUBLE_REQUEST_ID,
  RESPONSES_USAGE,
  CHAT_USAGE,
  PayloadOptions,
  responsesPayload,
  chatPayload,
} from './provider-double-payloads';
export type {
  FetchInput,
  FetchInit,
  RecordedProviderRequest,
  ProviderFault,
} from './provider-double-readers';

   
              
  
                                                                                             
                                                                                              
                                                                                   
   
export class ProviderDouble {
  #calls = 0;
  readonly #requests: RecordedProviderRequest[] = [];
  #primary: Record<string, unknown> = responsesPayload();
  #fallback: Record<string, unknown> = chatPayload();
                                                             
  #fault: ProviderFault | null = null;
  #gate: Promise<void> | null = null;
                                 
  #open: (() => void) | null = null;
  #original: typeof globalThis.fetch | null = null;

  get calls(): number {
    return this.#calls;
  }

  get requests(): readonly RecordedProviderRequest[] {
    return this.#requests;
  }

  get lastRequest(): RecordedProviderRequest | undefined {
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

  answerWith(body: Record<string, unknown>): void {
    this.#primary = body;
  }

  answerOnFallback(body: Record<string, unknown>): void {
    this.#fallback = body;
  }

                                                                                         
  failWith(fault: ProviderFault | null): void {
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
    const body = url.endsWith('/chat/completions') ? this.#fallback : this.#primary;
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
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
        const error = new Error('The provider call was given up.');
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
