import { buildErrorBody } from '../errors/catalogue';
import type { ErrorCode, ErrorResponseBody } from '../errors/catalogue';

   
                                 
  
                                                                                          
                                                                                           
                                                                                          
                                                                      
  
                                                                                       
                                                                                        
                                                                                 
   

                                                    
export type ProviderCause = 'timeout' | 'unavailable' | 'error';

export type ProviderFault =
  | { readonly kind: 'timeout' }
  | { readonly kind: 'refused' }
  | { readonly kind: 'unresolvable' }
  | { readonly kind: 'handshake' }
  | { readonly kind: 'status'; readonly status: number }
  | { readonly kind: 'envelope'; readonly status: number | null; readonly envelope: string }
  | { readonly kind: 'unusable'; readonly reason: string };

export interface ProviderOutcome {
  readonly cause: ProviderCause;
  readonly status: number;
  readonly code: ErrorCode;
                                                              
  readonly providerStatus: number | null;
}

const OUTCOMES: Readonly<
  Record<ProviderCause, { readonly status: number; readonly code: ErrorCode }>
> = {
  timeout: { status: 504, code: 'PROVIDER_TIMEOUT' },
  unavailable: { status: 503, code: 'PROVIDER_UNAVAILABLE' },
  error: { status: 502, code: 'PROVIDER_ERROR' },
};

export function providerOutcome(
  cause: ProviderCause,
  providerStatus: number | null,
): ProviderOutcome {
  const outcome = OUTCOMES[cause];
  return { cause, status: outcome.status, code: outcome.code, providerStatus };
}

   
                                                     
  
                                                                                          
                                                                                            
                                                                                              
   
export function classifyProviderFault(fault: ProviderFault): ProviderOutcome {
  if (fault.kind === 'timeout') {
    return providerOutcome('timeout', null);
  }
  if (fault.kind === 'status') {
    return providerOutcome(causeOfStatus(fault.status), fault.status);
  }
  if (fault.kind === 'envelope') {
    return providerOutcome(causeOfEnvelope(fault.envelope), fault.status);
  }
  if (fault.kind === 'unusable') {
    return providerOutcome('error', null);
  }
  return providerOutcome('unavailable', null);
}

   
                                    
  
                                                                                         
                                                                          
   
export function causeOfStatus(status: number): ProviderCause {
  return status === 429 ? 'unavailable' : 'error';
}

   
                                                              
  
                                                                                       
                                                                                             
                                                                                           
                                          
   
export function causeOfEnvelope(envelope: string): ProviderCause {
  const text = envelope.toLowerCase();
  if (text.includes('timeout')) {
    return 'timeout';
  }
  if (text.includes('rate_limit') || text.includes('rate limit')) {
    return 'unavailable';
  }
  return 'error';
}

export function providerFailureMessage(cause: ProviderCause): string {
  if (cause === 'timeout') {
    return 'The provider did not answer within the deadline.';
  }
  if (cause === 'unavailable') {
    return 'The provider could not be reached.';
  }
  return 'The provider answered with something the service cannot use.';
}

                                                      
export function providerFailureBody(
  outcome: ProviderOutcome,
  requestId: string,
): ErrorResponseBody {
  return buildErrorBody(outcome.code, providerFailureMessage(outcome.cause), requestId, {
    cause: outcome.cause,
    ...(outcome.providerStatus === null ? {} : { providerStatus: outcome.providerStatus }),
  });
}
