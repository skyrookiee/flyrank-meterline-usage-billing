   
                                         
  
                                                                                 
                                                                                
                                                                                    
                                                                                      
                                     
  
                                                                                      
                                                                                    
                                                        
   

   
                                                                  
  
                                                                                  
                                                          
   
export function encodeStripeForm(fields: Record<string, unknown>): URLSearchParams {
  const form = new URLSearchParams();
  appendFields(form, '', fields);
  return form;
}

   
                                   
  
                                                                                     
                                                                                     
                                    
   
function appendFields(
  form: URLSearchParams,
  prefix: string,
  fields: Record<string, unknown>,
): void {
  for (const [key, value] of Object.entries(fields)) {
    const path = prefix === '' ? key : `${prefix}[${key}]`;
    appendValue(form, path, value);
  }
}

                                                                      
function appendValue(form: URLSearchParams, path: string, value: unknown): void {
  if (value === undefined || value === null) {
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      appendValue(form, `${path}[${index}]`, item);
    });
    return;
  }

  if (typeof value === 'object') {
    appendFields(form, path, value as Record<string, unknown>);
    return;
  }

  if (typeof value === 'boolean') {
    form.append(path, value ? 'true' : 'false');
    return;
  }

  if (typeof value === 'string') {
    form.append(path, value);
    return;
  }

  if (typeof value === 'number' || typeof value === 'bigint') {
    form.append(path, String(value));
    return;
  }

                                                                                    
                                         
}
