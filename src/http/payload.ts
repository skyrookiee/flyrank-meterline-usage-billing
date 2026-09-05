   
                                  
  
                                                                                          
                                                                                          
                                
   

                                                                                   
export const UNDECLARED_FIELD_REASON = 'The payload does not declare this field.';

                                                          
export const BODY_MUST_BE_AN_OBJECT_REASON = 'The request body must be an object.';

                                                           
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

   
                                                             
  
                                       
                                                                                         
                                                                             
   
export function undeclaredFields(
  body: Record<string, unknown>,
  declared: readonly string[] = [],
): readonly string[] {
  return Object.keys(body).filter((field) => !declared.includes(field));
}
