import type { CanonicalUsageReport } from './usage-report';

   
                        
  
                                                                                          
                                                                                         
                                                   
  
                                                                                          
                                                                                      
   

   
                                               
  
                                                                                     
                                                       
   
export const AI_PROVIDER = 'AI_PROVIDER';

export interface ProviderMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

export interface CompletionRequest {
  readonly tenantId: string;
                                                                              
  readonly requestId: string;
  readonly messages: readonly ProviderMessage[];
                                                
  readonly maxOutputTokens: number;
                                            
  readonly reasoningEffort: string;
                                                    
  readonly timeoutMs: number;
}

export interface CompletionResponse {
  readonly content: string;
  readonly reasoningContent: string | null;
  readonly finishReason: string;
                                 
  readonly model: string;
                                                                                
  readonly providerRequestId: string | null;
                                                               
  readonly usage: CanonicalUsageReport | null;
}

                                                
export interface ProviderFailure {
                                                 
  readonly kind: 'timeout' | 'unavailable' | 'error';
  readonly message: string;
                                                              
  readonly providerStatus?: number;
}

   
                         
  
                                                                                          
                                                                                          
                                
   
export type ProviderOutcome =
  | { readonly ok: true; readonly response: CompletionResponse }
  | { readonly ok: false; readonly failure: ProviderFailure };

export interface AiProviderPort {
  complete(request: CompletionRequest): Promise<ProviderOutcome>;
}
