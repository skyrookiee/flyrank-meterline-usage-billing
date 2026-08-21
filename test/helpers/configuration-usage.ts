   
                                                                  
  
                                                                                           
                                                                                          
                                                                                             
                                                                                   
   

export interface ContractVariable {
  readonly name: string;
}

export interface VariableUsage {
  readonly variable: string;
                                                                                      
  readonly field: string | undefined;
                                                  
  readonly read: boolean;
}

   
                                                    
  
                                                                                             
                                                                                      
                           
   
export function inspectVariableUsage(
  rules: readonly ContractVariable[],
  resolverSource: string,
  applicationSource: string,
): VariableUsage[] {
  const fields = fieldsOf(resolverSource);

  return rules.map((rule) => {
    const field = fields.get(rule.name);
    return {
      variable: rule.name,
      field,
      read: field !== undefined && mentions(applicationSource, field),
    };
  });
}

   
                                                      
  
                                                                                          
                                                                                
   
function fieldsOf(resolverSource: string): Map<string, string> {
  const fields = new Map<string, string>();
  const pattern = /(?:^|\n)\s*(\w+):[^\n]*?'([A-Z][A-Z0-9_]*)'/g;

  for (const match of resolverSource.matchAll(pattern)) {
    const field = match[1];
    const variable = match[2];
    if (field !== undefined && variable !== undefined) {
      fields.set(variable, field);
    }
  }

  return fields;
}

function mentions(source: string, field: string): boolean {
  return new RegExp(`\\b${field}\\b`).test(source);
}
