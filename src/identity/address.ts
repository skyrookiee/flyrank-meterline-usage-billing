   
                           
  
                                                                                            
                                                                                             
                                                              
  
                                                                                           
                                                             
   

const ADDRESS = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export function isAddress(value: string): boolean {
  return ADDRESS.test(value);
}
