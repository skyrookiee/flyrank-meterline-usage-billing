   
                              
  
                                                                                             
                                                                                         
                                                                                        
                                                                     
   

export type ValueKind = 'integer' | 'enum' | 'text' | 'url' | 'postgresUrl' | 'directory';

export interface VariableRule {
  readonly name: string;
  readonly mandatory: boolean;
  readonly default?: string;
  readonly kind: ValueKind;
  readonly allowed?: readonly string[];
  readonly min?: number;
  readonly max?: number;
  readonly minLength?: number;
  readonly secret: boolean;
  readonly missingRemedy?: string;
}

   
                                             
  
                                                                                       
                                                                                       
                                                                                        
   
export const PAYMENT_PROVIDERS = ['stripe', 'mock', 'standin'] as const;

   
                                        
  
                                                                                       
                                                                               
   
export const AI_MODES = ['simulate', 'live'] as const;

   
                                                   
  
                                                                                        
                                                                          
   

export { RULES } from './contract-rules';
export { expectation, remedy } from './contract-advice';
