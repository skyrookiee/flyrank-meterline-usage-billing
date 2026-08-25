   
                        
  
                                                                                                 
                                                                                            
                             
  
                                                                                              
   

import type { UsageDimension } from '../errors/catalogue';

export const QUOTA_THRESHOLDS = [80, 100] as const;

                                              
export interface QuotaPosition {
  readonly dimension: UsageDimension;
                                                       
  readonly used: number;
  readonly limit: number;
}

   
                                         
  
                                                                                                 
                                                                                                
                
  
                                                                                          
                                                                                                
                                   
   
export function crossedThresholds(position: QuotaPosition): readonly number[] {
  if (position.limit <= 0) {
    return [];
  }

  return QUOTA_THRESHOLDS.filter((threshold) => position.used * 100 >= position.limit * threshold);
}
