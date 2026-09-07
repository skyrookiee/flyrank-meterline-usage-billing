   
                                                   
  
                                                                                  
                                                                                  
                                                                     
   

import type { VariableRule } from './contract';

                                                            
export function expectation(rule: VariableRule): string {
  switch (rule.kind) {
    case 'integer': {
      if (rule.min !== undefined && rule.max !== undefined) {
        return `an integer between ${rule.min} and ${rule.max}`;
      }
      if (rule.min !== undefined) {
        return `an integer of at least ${rule.min}`;
      }
      if (rule.max !== undefined) {
        return `an integer of at most ${rule.max}`;
      }
      return 'an integer';
    }
    case 'enum':
      return `one of: ${rule.allowed?.join(', ') ?? ''}`;
    case 'text':
      return rule.minLength === undefined
        ? 'a non-empty value'
        : `a value of at least ${rule.minLength} characters`;
    case 'url':
      return 'an absolute http or https URL';
    case 'postgresUrl':
      return 'an absolute postgresql:// URL';
    case 'directory':
      return 'a readable directory path';
  }
}

                                                                          
export function remedy(rule: VariableRule): string {
  if (rule.missingRemedy !== undefined) {
    return rule.missingRemedy;
  }
  return `Set ${rule.name} to ${expectation(rule)}.`;
}
