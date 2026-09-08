   
                           
  
                                                                                       
                                                                                     
                                      
   

import { createHash } from 'node:crypto';
import type { ServiceConfiguration } from '../config/configuration';
import { writeLog } from '../logging/logger';
import { classifyProviderFault } from './failure-taxonomy';
import { providerFailureMessage } from './failure-taxonomy';
import type { ProviderOutcome as ProviderFailureOutcome } from './failure-taxonomy';
import type { AiProviderPort } from './provider-port';
import type { CompletionRequest } from './provider-port';
import type { ProviderOutcome } from './provider-port';
import type { CanonicalUsageReport } from './usage-report';
import type { ProviderSurface, ProviderUsageSection, Exchange } from './provider-envelope';
import { readEnvelope, readJson } from './provider-envelope';
import { errorEnvelopeOf, transportFault } from './provider-transport';

export type { ProviderSurface, ProviderUsageSection } from './provider-envelope';

   
                                                                                  
  
                                                                                              
                                                                                              
                                                                                              
                                       
   
export type UsageNormaliser = (
  section: ProviderUsageSection | null,
  surface: ProviderSurface,
) => CanonicalUsageReport | null;

   
                                                                              
  
                                                                                            
                                                                                           
                
   
export function correlationIdentifier(requestId: string, tenantId: string): string {
  return createHash('sha256').update(`${requestId}:${tenantId}`).digest('hex').slice(0, 32);
}

   
               
  
                                                                                           
                                                                                            
                                                    
   
export class ProviderAdapter implements AiProviderPort {
                                                                           
  #working: ProviderSurface | null = null;

  constructor(
    private readonly configuration: ServiceConfiguration,
    private readonly normalise: UsageNormaliser,
  ) {}

  async complete(request: CompletionRequest): Promise<ProviderOutcome> {
    const correlationId = correlationIdentifier(request.requestId, request.tenantId);
    const surface = this.#surface();
    let attempts = 0;

    if (surface === 'responses' && this.configuration.aiTransport === 'auto') {
      attempts += 1;
      const primary = await this.#exchange('responses', request, correlationId, attempts);
      if (!primary.absent) {
        return primary.outcome;
      }
      attempts += 1;
      const fallback = await this.#exchange('chat', request, correlationId, attempts);
      if (fallback.outcome.ok) {
        this.#working = 'chat';
      }
      return fallback.outcome;
    }

    attempts += 1;
    return (await this.#exchange(surface, request, correlationId, attempts)).outcome;
  }

  #surface(): ProviderSurface {
    if (this.#working !== null) {
      return this.#working;
    }
    return this.configuration.aiTransport === 'chat' ? 'chat' : 'responses';
  }

  async #exchange(
    surface: ProviderSurface,
    request: CompletionRequest,
    correlationId: string,
    attempts: number,
  ): Promise<Exchange> {
    const url = this.#url(surface);
    const body = this.#body(surface, request);
    const credential = this.configuration.openaiApiKey?.value() ?? null;
    if (url === null || body === null || credential === null) {
      const outcome = classifyProviderFault({ kind: 'unusable', reason: 'not configured' });
      this.#log(request, correlationId, surface, 'failed', null, outcome, attempts);
      return { outcome: this.#failed(outcome), absent: false };
    }

    let answer: Response;
    try {
      answer = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${credential}`,
          'X-Correlation-Id': correlationId,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(request.timeoutMs),
      });
    } catch (error) {
      const outcome = classifyProviderFault(transportFault(error));
      this.#log(request, correlationId, surface, 'failed', null, outcome, attempts);
      return { outcome: this.#failed(outcome), absent: false };
    }

    if (answer.status === 404 || answer.status === 501) {
      const outcome = classifyProviderFault({ kind: 'status', status: answer.status });
      this.#log(request, correlationId, surface, 'absent', null, outcome, attempts);
      return { outcome: this.#failed(outcome), absent: true };
    }

    if (!answer.ok) {
      const envelope = await errorEnvelopeOf(answer);
      const outcome = classifyProviderFault(
        envelope === null
          ? { kind: 'status', status: answer.status }
          : { kind: 'envelope', status: answer.status, envelope },
      );
      this.#log(request, correlationId, surface, 'failed', null, outcome, attempts);
      return { outcome: this.#failed(outcome), absent: false };
    }

    const payload = await readJson(answer);
    const envelope = payload === null ? null : readEnvelope(surface, payload);
    if (envelope === null) {
      const outcome = classifyProviderFault({ kind: 'unusable', reason: 'unreadable payload' });
      this.#log(request, correlationId, surface, 'unusable_payload', null, outcome, attempts);
      return { outcome: this.#failed(outcome), absent: false };
    }

    this.#log(
      request,
      correlationId,
      surface,
      'answered',
      envelope.providerRequestId,
      null,
      attempts,
    );
    return {
      outcome: {
        ok: true,
        response: {
          content: envelope.content,
          reasoningContent: envelope.reasoningContent,
          finishReason: envelope.finishReason,
          model: envelope.model ?? this.configuration.openaiModel ?? '',
          providerRequestId: envelope.providerRequestId,
          usage: this.normalise(envelope.usage, surface),
        },
      },
      absent: false,
    };
  }

                                                                                             
  #url(surface: ProviderSurface): string | null {
    const base = this.configuration.openaiBaseUrl;
    if (base === undefined) {
      return null;
    }
    const trimmed = base.endsWith('/') ? base.slice(0, -1) : base;
    return surface === 'responses' ? `${trimmed}/responses` : `${trimmed}/chat/completions`;
  }

                                                                                                
  #body(surface: ProviderSurface, request: CompletionRequest): Record<string, unknown> | null {
    const model = this.configuration.openaiModel;
    if (model === undefined) {
      return null;
    }
    const instruction = request.messages.find((message) => message.role === 'system')?.content;
    const callerText = request.messages.find((message) => message.role === 'user')?.content;
    if (instruction === undefined || callerText === undefined) {
      return null;
    }

    if (surface === 'responses') {
      return {
        model,
        input: callerText,
        instructions: instruction,
        reasoning: { effort: request.reasoningEffort },
        max_output_tokens: request.maxOutputTokens,
      };
    }

    return {
      model,
      messages: [
        { role: 'system', content: instruction },
        { role: 'user', content: callerText },
      ],
      reasoning_effort: request.reasoningEffort,
      max_completion_tokens: request.maxOutputTokens,
    };
  }

  #failed(outcome: ProviderFailureOutcome): ProviderOutcome {
    return {
      ok: false,
      failure: {
        kind: outcome.cause,
        message: providerFailureMessage(outcome.cause),
        ...(outcome.providerStatus === null ? {} : { providerStatus: outcome.providerStatus }),
      },
    };
  }

     
                            
    
                                                                                          
                                                                                             
                                                                                        
                                                                                           
                                                         
     
  #log(
    request: CompletionRequest,
    correlationId: string,
    transport: ProviderSurface,
    outcome: string,
    providerRequestId: string | null,
    failure: ProviderFailureOutcome | null,
    attempts: number,
  ): void {
    writeLog('info', 'ai.provider', {
                                                                                           
                                                                                             
                                                                                         
      aiRequestId: request.requestId,
      tenantId: request.tenantId,
      correlationId,
      transport,
      outcome,
      providerRequestId,
      attempts,
      ...(failure === null ? {} : { cause: failure.cause, providerStatus: failure.providerStatus }),
    });
  }
}
