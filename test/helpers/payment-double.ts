   
                                             
  
                                                                                          
                                                                                          
                                                                                              
                                                                              
  
                                                                                               
                                                                                             
                                                                            
   

type FetchInput = Parameters<typeof fetch>[0];

type FetchInit = Parameters<typeof fetch>[1];

export interface RecordedPaymentRequest {
  readonly url: string;
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Record<string, unknown>;
}

                                                 
export type PaymentFault =
  | { readonly kind: 'timeout' }
  | { readonly kind: 'refused' }
  | { readonly kind: 'status'; readonly status: number }
  | { readonly kind: 'unreadable' };

export const DOUBLE_SESSION: Record<string, unknown> = {
  id: 'cs_meterline_double_0001',
  url: 'https://checkout.meterline.local/session/cs_meterline_double_0001',
  customer: 'cus_meterline_double_0001',
};

export const DOUBLE_SUBSCRIPTION: Record<string, unknown> = {
  id: 'sub_meterline_double_0001',
  customer: 'cus_meterline_double_0001',
  status: 'active',
  current_period_start: 1_700_000_000,
  current_period_end: 1_702_592_000,
  canceled_at: null,
  metadata: { plan_code: 'pro' },
};

   
              
  
                                                                                          
                                                                                              
                                                                                       
              
   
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

function recorded(input: FetchInput, init: FetchInit | undefined): RecordedPaymentRequest {
  return {
    url: urlOf(input),
    method: init?.method ?? 'GET',
    headers: headersOf(init?.headers),
    body: bodyOf(init?.body),
  };
}

function urlOf(input: FetchInput): string {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return input.url;
}

   
                                                                      
  
                                                                                             
                                                                                        
   
function headersOf(headers: RequestInit['headers'] | undefined): Record<string, string> {
  const collected: Record<string, string> = {};
  if (headers === undefined) {
    return collected;
  }

  if (headers instanceof Headers) {
    headers.forEach((value, name) => {
      collected[name.toLowerCase()] = value;
    });
    return collected;
  }

  if (Array.isArray(headers)) {
    for (const pair of headers) {
      collected[pair[0].toLowerCase()] = pair[1];
    }
    return collected;
  }

  for (const name of Object.keys(headers)) {
    const value = headers[name];
    if (typeof value === 'string') {
      collected[name.toLowerCase()] = value;
    }
  }
  return collected;
}

function bodyOf(body: RequestInit['body'] | null | undefined): Record<string, unknown> {
  if (typeof body !== 'string') {
    return {};
  }

  try {
    const parsed: unknown = JSON.parse(body);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function failed(fault: PaymentFault): Response {
  if (fault.kind === 'timeout') {
    throw transportFault('TimeoutError');
  }
  if (fault.kind === 'refused') {
    throw transportFault('PaymentTransportError', 'ECONNREFUSED');
  }
  if (fault.kind === 'status') {
    return json({ error: { message: 'The provider refused the request.' } }, fault.status);
  }
  return new Response('this is not a body the service can read', {
    status: 200,
    headers: { 'Content-Type': 'text/plain' },
  });
}

function json(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function transportFault(name: string, code?: string): Error {
  const error = new Error(`The payment provider could not be reached: ${code ?? name}.`);
  error.name = name;
  if (code !== undefined) {
    (error as Error & { cause?: { code: string } }).cause = { code };
  }
  return error;
}

                                                     
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
