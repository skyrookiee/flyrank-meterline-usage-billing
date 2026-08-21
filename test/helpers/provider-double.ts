   
                                     
  
                                                                                             
                                                                                              
                                                                                                
                                                                                  
  
                                                                                               
                                                                                                 
                                                                                                
              
   

type FetchInput = Parameters<typeof fetch>[0];

type FetchInit = Parameters<typeof fetch>[1];

export interface RecordedProviderRequest {
  readonly url: string;
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Record<string, unknown>;
}

                                                 
export type ProviderFault =
  | { readonly kind: 'timeout' }
  | { readonly kind: 'unreachable' }
  | { readonly kind: 'refused' }
  | { readonly kind: 'status'; readonly status: number }
  | { readonly kind: 'envelope'; readonly status: number; readonly code: string };

export const DOUBLE_CONTENT =
  'Idempotency is a property of the request; deduplication is a property of the data.';

export const DOUBLE_MODEL = 'meterline-double-model';

export const DOUBLE_REQUEST_ID = 'resp-meterline-double-0001';

export const RESPONSES_USAGE: Record<string, unknown> = {
  input_tokens: 1240,
  output_tokens: 312,
  total_tokens: 1552,
  input_tokens_details: { cached_tokens: 640 },
  output_tokens_details: { reasoning_tokens: 118 },
};

export const CHAT_USAGE: Record<string, unknown> = {
  prompt_tokens: 1240,
  completion_tokens: 312,
  total_tokens: 1552,
  prompt_tokens_details: { cached_tokens: 640 },
};

export interface PayloadOptions {
  readonly content?: string;
  readonly finishReason?: string;
                                                                                 
  readonly usage?: Record<string, unknown>;
}

export function responsesPayload(options: PayloadOptions = {}): Record<string, unknown> {
  const content = options.content ?? DOUBLE_CONTENT;
  const finishReason = options.finishReason ?? 'stop';

  const body: Record<string, unknown> = {
    id: DOUBLE_REQUEST_ID,
    model: DOUBLE_MODEL,
    output: [{ type: 'message', content: [{ type: 'output_text', text: content }] }],
    usage: options.usage ?? RESPONSES_USAGE,
  };

  if (finishReason === 'stop') {
    body['status'] = 'completed';
    return body;
  }

  body['status'] = 'incomplete';
  body['incomplete_details'] = {
    reason: finishReason === 'length' ? 'max_output_tokens' : finishReason,
  };
  return body;
}

export function chatPayload(options: PayloadOptions = {}): Record<string, unknown> {
  const content = options.content ?? DOUBLE_CONTENT;

  return {
    id: DOUBLE_REQUEST_ID,
    model: DOUBLE_MODEL,
    choices: [
      {
        message: { role: 'assistant', content },
        finish_reason: options.finishReason ?? 'stop',
      },
    ],
    usage: options.usage ?? CHAT_USAGE,
  };
}

   
              
  
                                                                                             
                                                                                              
                                                                                   
   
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

function recorded(input: FetchInput, init: FetchInit | undefined): RecordedProviderRequest {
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

function failed(fault: ProviderFault): Response {
  if (fault.kind === 'timeout') {
    throw transportFault('TimeoutError');
  }
  if (fault.kind === 'unreachable') {
    throw transportFault('ProviderTransportError', 'ENOTFOUND');
  }
  if (fault.kind === 'refused') {
    throw transportFault('ProviderTransportError', 'ECONNREFUSED');
  }
  if (fault.kind === 'status') {
    return new Response('{}', { status: fault.status });
  }

  return new Response(
    JSON.stringify({ error: { code: fault.code, type: fault.code, message: fault.code } }),
    { status: fault.status, headers: { 'Content-Type': 'application/json' } },
  );
}

function transportFault(name: string, code?: string): Error {
  const error = new Error(`The provider could not be reached: ${code ?? name}.`);
  error.name = name;
  if (code !== undefined) {
    (error as Error & { cause?: { code: string } }).cause = { code };
  }
  return error;
}

                                                     
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
