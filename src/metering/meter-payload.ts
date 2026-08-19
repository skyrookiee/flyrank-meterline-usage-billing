   
                        
  
                                                                                               
                                                                                              
                                                                                                
                 
  
                                                                                               
                                             
   

                                            
export const METADATA_KEY_LIMIT = 16;

const DECLARED_FIELDS: readonly string[] = ['metadata'];

                                                                       
export interface MeterProblem {
  readonly field: string;
  readonly reason: string;
}

export interface MeterPayload {
                                                                          
  readonly metadata: Record<string, unknown> | null;
}

                                              
export type MeterValidation =
  | { readonly ok: true; readonly value: MeterPayload }
  | { readonly ok: false; readonly problems: readonly MeterProblem[] };

   
                                        
  
                                                                                              
   
export function validateMeterPayload(payload: unknown): MeterValidation {
  if (payload === undefined || payload === null) {
    return { ok: true, value: { metadata: null } };
  }
  if (!isPlainObject(payload)) {
    return {
      ok: false,
      problems: [{ field: 'body', reason: 'The request body must be an object.' }],
    };
  }

  const problems: MeterProblem[] = [];
  for (const field of Object.keys(payload)) {
    if (!DECLARED_FIELDS.includes(field)) {
      problems.push({ field, reason: 'The payload does not declare this field.' });
    }
  }

  let metadata: Record<string, unknown> | null = null;
  const given = payload['metadata'];
  if (given !== undefined) {
    if (!isPlainObject(given)) {
      problems.push({ field: 'metadata', reason: 'The metadata must be an object.' });
    } else {
      if (Object.keys(given).length > METADATA_KEY_LIMIT) {
        problems.push({
          field: 'metadata',
          reason: `The metadata carries more than ${METADATA_KEY_LIMIT} keys.`,
        });
      }
      metadata = given;
    }
  }

  if (problems.length > 0) {
    return { ok: false, problems };
  }
  return { ok: true, value: { metadata } };
}

                                                           
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
