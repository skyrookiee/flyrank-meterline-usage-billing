import type { CompletionResponse } from './provider-port';

   
                          
  
                                                                                             
                                                                                           
                                                                                             
                                      
  
                                                                                             
                                                                                             
                              
   

export type AnswerDiscardReason =
  | 'no-content'
  | 'over-size-cap'
  | 'truncated'
  | 'content-filtered'
  | 'tool-call'
  | 'unrecognised-answer'
  | 'inconsistent-report';

                                    
export interface DiscardedAnswer {
  readonly accepted: false;
                                    
  readonly reason: AnswerDiscardReason;
                                                                
  readonly detail: string;
}

                                   
export interface AcceptedAnswer {
  readonly accepted: true;
  readonly response: CompletionResponse;
}

export type AnswerOutcome = AcceptedAnswer | DiscardedAnswer;

   
                    
  
                                                                                            
                                                                                           
                                                                                             
                                                                                     
   
export function validateAnswer(
  response: CompletionResponse,
  maxOutputTokens: number,
): AnswerOutcome {
  if (response.content.trim() === '') {
    return discard('no-content', 'the answer carries no content');
  }

  if (response.usage !== null && response.usage.outputTokens > maxOutputTokens) {
    return discard(
      'over-size-cap',
      `the reported output count ${response.usage.outputTokens} is above the ceiling ${maxOutputTokens}`,
    );
  }

  if (response.finishReason === 'length') {
    return discard('truncated', 'the answer stopped because it reached the output ceiling');
  }

  if (response.finishReason === 'content_filter') {
    return discard('content-filtered', 'the answer was filtered before it was finished');
  }

  if (response.finishReason === 'tool_calls') {
    return discard('tool-call', 'the answer reports a tool call');
  }

  if (response.finishReason !== 'stop') {
    return discard(
      'unrecognised-answer',
      `the answer stopped for a reason the service does not know: ${response.finishReason}`,
    );
  }

  if (response.usage === null) {
    return discard(
      'inconsistent-report',
      'the provider sent no usable usage report, so the answer cannot be priced',
    );
  }

  return { accepted: true, response };
}

function discard(reason: AnswerDiscardReason, detail: string): DiscardedAnswer {
  return { accepted: false, reason, detail };
}
