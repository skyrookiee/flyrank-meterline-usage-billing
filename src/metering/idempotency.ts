import { createHash } from 'node:crypto';

   
                                                                          
  
                                                                                         
                                                                                           
                                                                                             
                                                                                 
  
                                                                                              
                       
   

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const IDEMPOTENCY_KEY_MAX_LENGTH = 255;

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

                                                         
export type KeyInspection =
  | { readonly kind: 'absent' }
  | { readonly kind: 'invalid'; readonly reason: string }
  | { readonly kind: 'valid'; readonly key: string };

   
                                   
  
                                                                                          
                                                                                       
                                                                                              
                                                                                           
   
export function inspectIdempotencyKey(raw: string | undefined): KeyInspection {
  if (raw === undefined) {
    return { kind: 'absent' };
  }
  if (raw === '') {
    return { kind: 'invalid', reason: 'The idempotency key is empty.' };
  }
  if (raw.trim() === '') {
    return { kind: 'invalid', reason: 'The idempotency key holds nothing but whitespace.' };
  }
  if (raw.length > IDEMPOTENCY_KEY_MAX_LENGTH) {
    return {
      kind: 'invalid',
      reason: `The idempotency key is longer than ${IDEMPOTENCY_KEY_MAX_LENGTH} characters.`,
    };
  }
  if (CONTROL_CHARACTERS.test(raw)) {
    return { kind: 'invalid', reason: 'The idempotency key carries a control character.' };
  }
  return { kind: 'valid', key: raw };
}

   
                                   
  
                                                                                             
                                                                                      
                                                                                  
   
export function canonicalRequest(method: string, path: string, body: unknown): string {
  return JSON.stringify({
    method,
    path: pathWithoutQuery(path),
    body: canonicalValue(body ?? {}),
  });
}

export function fingerprintOf(method: string, path: string, body: unknown): string {
  return createHash('sha256')
    .update(canonicalRequest(method, path, body))
    .digest('hex');
}

export type Delivery = 'replay' | 'conflict';

                                                                                               
export function classifyDelivery(stored: string, computed: string): Delivery {
  return stored === computed ? 'replay' : 'conflict';
}

                                                                       
function pathWithoutQuery(path: string): string {
  const mark = path.indexOf('?');
  return mark === -1 ? path : path.slice(0, mark);
}

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalValue);
  }
  if (value !== null && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      result[key] = canonicalValue(source[key]);
    }
    return result;
  }
  return value;
}
