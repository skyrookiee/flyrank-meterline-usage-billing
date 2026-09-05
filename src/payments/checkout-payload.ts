import {
  BODY_MUST_BE_AN_OBJECT_REASON,
  UNDECLARED_FIELD_REASON,
  isPlainObject,
  undeclaredFields,
} from '../http/payload';
   
                        
  
                                                                                                
                                                                                           
                                                                                             
   

export const CHECKOUT_FIELDS: readonly string[] = ['planCode'];

                                                                       
export interface CheckoutProblem {
  readonly field: string;
  readonly reason: string;
}

export interface CheckoutPayload {
  readonly planCode: string;
}

                                              
export type CheckoutValidation =
  | { readonly ok: true; readonly value: CheckoutPayload }
  | { readonly ok: false; readonly problems: readonly CheckoutProblem[] };

   
                                
  
                                                                                                
                                
   
export function validateCheckoutPayload(payload: unknown): CheckoutValidation {
  if (!isPlainObject(payload)) {
    return {
      ok: false,
      problems: [{ field: 'body', reason: BODY_MUST_BE_AN_OBJECT_REASON }],
    };
  }

  const problems: CheckoutProblem[] = [];
  for (const field of undeclaredFields(payload, CHECKOUT_FIELDS)) {
    problems.push({ field, reason: UNDECLARED_FIELD_REASON });
  }

  const given = payload['planCode'];
  let planCode: string | undefined;
  if (given === undefined) {
    problems.push({ field: 'planCode', reason: 'The plan code is missing.' });
  } else if (typeof given !== 'string') {
    problems.push({ field: 'planCode', reason: 'The plan code must be a string.' });
  } else if (given.trim() === '') {
    problems.push({ field: 'planCode', reason: 'The plan code is empty.' });
  } else {
    planCode = given.trim();
  }

  if (problems.length > 0 || planCode === undefined) {
    return { ok: false, problems };
  }
  return { ok: true, value: { planCode } };
}
