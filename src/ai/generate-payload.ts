import {
  BODY_MUST_BE_AN_OBJECT_REASON,
  UNDECLARED_FIELD_REASON,
  isPlainObject,
  undeclaredFields,
} from '../http/payload';
   
                           
  
                                                                                             
                                                                                                
                          
  
                                                                                               
                                                                                         
             
   

export const GENERATE_FIELDS: readonly string[] = ['prompt'];

                                                                       
export interface GenerateProblem {
  readonly field: string;
  readonly reason: string;
}

export interface GeneratePayload {
                           
  readonly prompt: string;
}

                                              
export type GenerateValidation =
  | { readonly ok: true; readonly value: GeneratePayload }
  | { readonly ok: false; readonly problems: readonly GenerateProblem[] };

   
                                           
  
                                                                                            
                                                                                               
                                
   
export function validateGeneratePayload(payload: unknown): GenerateValidation {
  if (!isPlainObject(payload)) {
    return {
      ok: false,
      problems: [{ field: 'body', reason: BODY_MUST_BE_AN_OBJECT_REASON }],
    };
  }

  const problems: GenerateProblem[] = [];
  for (const field of undeclaredFields(payload, GENERATE_FIELDS)) {
    problems.push({ field, reason: UNDECLARED_FIELD_REASON });
  }

  const given = payload['prompt'];
  if (given === undefined) {
    problems.push({ field: 'prompt', reason: 'The prompt is required.' });
  } else if (typeof given !== 'string') {
    problems.push({ field: 'prompt', reason: 'The prompt must be text.' });
  } else if (given.trim() === '') {
    problems.push({ field: 'prompt', reason: 'The prompt carries no text.' });
  }

  if (problems.length > 0) {
    return { ok: false, problems };
  }
  return { ok: true, value: { prompt: given as string } };
}
