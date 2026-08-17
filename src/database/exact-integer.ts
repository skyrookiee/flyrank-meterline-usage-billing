   
                                                
  
                                                                                          
                                                                                        
                                                                          
   

                                                            
export const BIGINT_TYPE_ID = 20;

                                                    
export class WideIntegerOutOfRange extends Error {
  constructor(readonly value: string) {
    super(
      `A 64-bit integer value is beyond the safe integer bound and cannot be read exactly: ${value}`,
    );
    this.name = 'WideIntegerOutOfRange';
  }
}

                                                                                         
export function readExactInteger(raw: string): number {
  const value = Number(raw);
  if (!Number.isSafeInteger(value)) {
    throw new WideIntegerOutOfRange(raw);
  }
  return value;
}
