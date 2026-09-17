import { SetMetadata } from '@nestjs/common';

   
                              
  
                                                                                          
                                                                                        
                            
   
export interface RouteDescription {
                                                       
  readonly summary: string;
                                                          
  readonly description: string;
  readonly tags: readonly string[];
                                              
  readonly security?: boolean;
                                                     
  readonly body?: { readonly required: boolean; readonly description: string };
  readonly responses?: Readonly<Record<string, string>>;
                                                           
  readonly parameters?: readonly {
    readonly name: string;
    readonly in: string;
    readonly required: boolean;
    readonly description: string;
  }[];
     
                                         
    
                                                                                      
                                                 
     
  readonly formats?: readonly { readonly suffix: string; readonly summary: string }[];
}

export const DESCRIPTION_METADATA = 'meterline:description';

   
                     
  
                                                                                     
                                                                                      
                                                      
   
export const Described = (description: RouteDescription): MethodDecorator =>
  SetMetadata(DESCRIPTION_METADATA, description);

   
                                                 
  
                                                                                           
   
export function descriptionOf(handler: unknown): RouteDescription | undefined {
  if (typeof handler !== 'function') {
    return undefined;
  }
  const found: unknown = Reflect.getMetadata(DESCRIPTION_METADATA, handler);
  return found === undefined ? undefined : (found as RouteDescription);
}
