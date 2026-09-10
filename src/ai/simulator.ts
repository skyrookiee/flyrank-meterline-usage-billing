import { createHash } from 'node:crypto';
import type { CompletionRequest, CompletionResponse, ProviderOutcome } from './provider-port';
import type { AiProviderPort } from './provider-port';
import { buildUsageReport } from './usage-report';

   
                          
  
                                                                                         
                                                                                      
                                                                                         
                                                                                      
                                                                                        
                                                   
  
                                                                                       
                                                        
   

export const SIMULATED_MODEL = 'meterline-simulator-v1';

const CHARACTERS_PER_TOKEN = 4;

const CACHED_SHARE = 3;

const REASONING_SHARE = 3;

const MINIMUM_OUTPUT_TOKENS = 64;

export class SimulatedAiProvider implements AiProviderPort {
     
                                                               
    
                                                                                        
                                                 
     
  complete(request: CompletionRequest): Promise<ProviderOutcome> {
    const characters = request.messages.reduce(
      (total, message) => total + message.content.length,
      0,
    );

    const inputTokens = Math.ceil(characters / CHARACTERS_PER_TOKEN) + 8;
    const cachedInputTokens = Math.floor(inputTokens / CACHED_SHARE);
    const outputTokens = Math.min(request.maxOutputTokens, MINIMUM_OUTPUT_TOKENS + characters / 8);
    const reasoningTokens = Math.floor(outputTokens / REASONING_SHARE);

    const report = buildUsageReport({
      inputTokens,
      cachedInputTokens,
      outputTokens: Math.floor(outputTokens),
      reasoningTokens,
    });

    const response: CompletionResponse = {
      content: `Simulated completion for: ${callerText(request).slice(0, 120)}`,
      reasoningContent: null,
      finishReason: 'stop',
      model: SIMULATED_MODEL,
      providerRequestId: identifierFor(request),
      usage: report,
    };

    return Promise.resolve({ ok: true, response });
  }
}

                                                                                
function callerText(request: CompletionRequest): string {
  const turn = request.messages.find((message) => message.role === 'user');
  return turn === undefined ? '' : turn.content;
}

   
                                                       
  
                                                                                         
                                             
   
function identifierFor(request: CompletionRequest): string {
  const digest = createHash('sha256')
    .update(`${request.tenantId}:${request.requestId}`)
    .digest('hex');
  return `sim_${digest.slice(0, 16)}`;
}
