   
                                                           
  
                                                                                     
                                                                                    
                                                                   
   

import type { ProviderOutcome } from './provider-port';

export type ProviderSurface = 'responses' | 'chat';

                                                               
export type ProviderUsageSection = Readonly<Record<string, unknown>>;

interface ProviderEnvelope {
  readonly content: string;
  readonly reasoningContent: string | null;
  readonly finishReason: string;
  readonly model: string | null;
  readonly providerRequestId: string | null;
  readonly usage: ProviderUsageSection | null;
}

export interface Exchange {
  readonly outcome: ProviderOutcome;
                                                                    
  readonly absent: boolean;
}

const CHAT_FINISH_REASONS: Readonly<Record<string, string>> = {
  stop: 'stop',
  length: 'length',
  content_filter: 'content_filter',
  tool_calls: 'tool_calls',
  function_call: 'tool_calls',
};

export function readEnvelope(surface: ProviderSurface, payload: unknown): ProviderEnvelope | null {
  return surface === 'responses' ? readResponsesEnvelope(payload) : readChatEnvelope(payload);
}

export function readResponsesEnvelope(payload: unknown): ProviderEnvelope | null {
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

export function readChatEnvelope(payload: unknown): ProviderEnvelope | null {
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

export function responsesFinishReason(payload: Record<string, unknown>): string {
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

   
                                                   
  
                                                                                        
                                                                                          
   
export function chatFinishReason(raw: unknown): string {
  const reason = textOf(raw);
  if (reason === null) {
    return 'stop';
  }
  return CHAT_FINISH_REASONS[reason] ?? reason;
}

export function textsOf(raw: unknown): string[] {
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

export function reasoningOf(item: Record<string, unknown>): string | null {
  for (const key of ['summary', 'content']) {
    const texts = textsOf(item[key]);
    if (texts.length > 0) {
      return texts.join('');
    }
  }
  return null;
}

                                                          
export function usageSectionOf(raw: unknown): ProviderUsageSection | null {
  return isRecord(raw) ? raw : null;
}

                                                                         
export async function readJson(answer: Response): Promise<unknown> {
  try {
    const text = await answer.text();
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return null;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

                                                        
export function textOf(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}
