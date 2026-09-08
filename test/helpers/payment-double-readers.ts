   
                                        
  
                                                                                     
                                                                                    
   

   
                                             
  
                                                                                          
                                                                                          
                                                                                              
                                                                              
  
                                                                                               
                                                                                             
                                                                            
   

export type FetchInput = Parameters<typeof fetch>[0];

export type FetchInit = Parameters<typeof fetch>[1];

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

export function recorded(input: FetchInput, init: FetchInit | undefined): RecordedPaymentRequest {
  return {
    url: urlOf(input),
    method: init?.method ?? 'GET',
    headers: headersOf(init?.headers),
    body: bodyOf(init?.body),
  };
}

export function urlOf(input: FetchInput): string {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return input.url;
}

   
                                                                      
  
                                                                                             
                                                                                        
   
export function headersOf(headers: RequestInit['headers'] | undefined): Record<string, string> {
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

export function bodyOf(body: RequestInit['body'] | null | undefined): Record<string, unknown> {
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

export function failed(fault: PaymentFault): Response {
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

export function json(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function transportFault(name: string, code?: string): Error {
  const error = new Error(`The payment provider could not be reached: ${code ?? name}.`);
  error.name = name;
  if (code !== undefined) {
    (error as Error & { cause?: { code: string } }).cause = { code };
  }
  return error;
}

                                                     
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
