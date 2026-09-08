   
                                                 
  
                                                                                        
                                                                                     
                          
   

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
