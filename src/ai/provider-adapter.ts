import { createHash } from 'node:crypto';
import type { ServiceConfiguration } from '../config/configuration';
import { writeLog } from '../logging/logger';
import { classifyProviderFault, providerFailureMessage } from './failure-taxonomy';
import type { ProviderFault, ProviderOutcome as ProviderFailureOutcome } from './failure-taxonomy';
import type { AiProviderPort, CompletionRequest, ProviderOutcome } from './provider-port';
import type { CanonicalUsageReport } from './usage-report';

   
                        
  
                                                                                      
                                                                                     
                                                                                       
                                      
  
                                                                                           
                                                                                             
                                                                                
   

export type ProviderSurface = 'responses' | 'chat';

                                                               
export type ProviderUsageSection = Readonly<Record<string, unknown>>;

   
                                                                                  
  
                                                                                              
                                                                                              
                                                                                              
                                       
   
export type UsageNormaliser = (
  section: ProviderUsageSection | null,
  surface: ProviderSurface,
) => CanonicalUsageReport | null;

   
                                                                              
  
                                                                                            
                                                                                           
                
   
export function correlationIdentifier(requestId: string, tenantId: string): string {
  return createHash('sha256').update(`${requestId}:${tenantId}`).digest('hex').slice(0, 32);
}

interface ProviderEnvelope {
  readonly content: string;
  readonly reasoningContent: string | null;
  readonly finishReason: string;
  readonly model: string | null;
  readonly providerRequestId: string | null;
  readonly usage: ProviderUsageSection | null;
}

interface Exchange {
  readonly outcome: ProviderOutcome;
                                                                    
  readonly absent: boolean;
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

   
                                                                  
  
                                                                                             
                                                                                          
                                                                       
   
function transportFault(error: unknown): ProviderFault {
  if (isTimeout(error)) {
    return { kind: 'timeout' };
  }
  const code = isRecord(error) && isRecord(error['cause']) ? textOf(error['cause']['code']) : null;
  if (code === 'ECONNREFUSED') {
    return { kind: 'refused' };
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return { kind: 'unresolvable' };
  }
  return { kind: 'handshake' };
}

   
                                                                   
  
                                                                                          
                                                                                             
                  
   
async function errorEnvelopeOf(answer: Response): Promise<string | null> {
  const payload = await readJson(answer);
  if (!isRecord(payload)) {
    return null;
  }
  const error = payload['error'];
  if (!isRecord(error)) {
    return null;
  }
  return textOf(error['code']) ?? textOf(error['type']);
}

const CHAT_FINISH_REASONS: Readonly<Record<string, string>> = {
  stop: 'stop',
  length: 'length',
  content_filter: 'content_filter',
  tool_calls: 'tool_calls',
  function_call: 'tool_calls',
};

function readEnvelope(surface: ProviderSurface, payload: unknown): ProviderEnvelope | null {
  return surface === 'responses' ? readResponsesEnvelope(payload) : readChatEnvelope(payload);
}

function readResponsesEnvelope(payload: unknown): ProviderEnvelope | null {
  if (!isRecord(payload)) {
    return null;
  }
  const output = payload['output'];
  if (!Array.isArray(output)) {
    return null;
  }

  const texts: string[] = [];
  let reasoning: string | null = null;
  for (const item of output) {
    if (!isRecord(item)) {
      continue;
    }
    if (item['type'] === 'message') {
      texts.push(...textsOf(item['content']));
    } else if (item['type'] === 'reasoning' && reasoning === null) {
      reasoning = reasoningOf(item);
    }
  }

  const content = texts.join('');
  if (content === '') {
    return null;
  }

  return {
    content,
    reasoningContent: reasoning,
    finishReason: responsesFinishReason(payload),
    model: textOf(payload['model']),
    providerRequestId: textOf(payload['id']),
    usage: usageSectionOf(payload['usage']),
  };
}

function readChatEnvelope(payload: unknown): ProviderEnvelope | null {
  if (!isRecord(payload)) {
    return null;
  }
  const choices = payload['choices'];
  if (!Array.isArray(choices) || choices.length === 0) {
    return null;
  }
  const choice: unknown = choices[0];
  if (!isRecord(choice)) {
    return null;
  }
  const message = choice['message'];
  if (!isRecord(message)) {
    return null;
  }
  const content = textOf(message['content']);
  if (content === null || content === '') {
    return null;
  }

  return {
    content,
    reasoningContent: textOf(message['reasoning_content']),
    finishReason: chatFinishReason(choice['finish_reason']),
    model: textOf(payload['model']),
    providerRequestId: textOf(payload['id']),
    usage: usageSectionOf(payload['usage']),
  };
}

function responsesFinishReason(payload: Record<string, unknown>): string {
  if (textOf(payload['status']) !== 'incomplete') {
    return 'stop';
  }
  const details = payload['incomplete_details'];
  if (!isRecord(details)) {
    return 'length';
  }
  const reason = textOf(details['reason']);
  if (reason === 'max_output_tokens') {
    return 'length';
  }
  if (reason === 'content_filter') {
    return 'content_filter';
  }
  return reason ?? 'length';
}

   
                                                   
  
                                                                                        
                                                                                          
   
function chatFinishReason(raw: unknown): string {
  const reason = textOf(raw);
  if (reason === null) {
    return 'stop';
  }
  return CHAT_FINISH_REASONS[reason] ?? reason;
}

function textsOf(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const texts: string[] = [];
  for (const part of raw) {
    if (isRecord(part) && typeof part['text'] === 'string') {
      texts.push(part['text']);
    }
  }
  return texts;
}

function reasoningOf(item: Record<string, unknown>): string | null {
  for (const key of ['summary', 'content']) {
    const texts = textsOf(item[key]);
    if (texts.length > 0) {
      return texts.join('');
    }
  }
  return null;
}

                                                          
function usageSectionOf(raw: unknown): ProviderUsageSection | null {
  return isRecord(raw) ? raw : null;
}

                                                                         
async function readJson(answer: Response): Promise<unknown> {
  try {
    const text = await answer.text();
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

                                                        
function textOf(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

                                                              
function isTimeout(error: unknown): boolean {
  return isRecord(error) && (error['name'] === 'TimeoutError' || error['name'] === 'AbortError');
}
