   
                           
  
                                                                                             
                                                                                                
                          
  
                                                                                               
                                                                                         
             
   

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
      problems: [{ field: 'body', reason: 'The request body must be an object.' }],
    };
  }

  const problems: GenerateProblem[] = [];
  for (const field of Object.keys(payload)) {
    if (!GENERATE_FIELDS.includes(field)) {
      problems.push({ field, reason: 'The payload does not declare this field.' });
    }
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

                                                           
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
