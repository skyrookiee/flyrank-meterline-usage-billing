   
                                           
  
                                                                                       
                                                                                          
                                                                                          
                                    
  
                                                                                        
                                                                                          
                                                                                 
                                            
  
                                                                                         
                                                                                          
                                  
   

                                          
export const PAGE_WIDTH = 595.28;

                                           
export const PAGE_HEIGHT = 841.89;

                                                       
export const MARGIN = 48;

                                        
export const TOP_MARGIN = 56;

                                           
export const BOTTOM_MARGIN = 48;

export const CONTENT = PAGE_WIDTH - MARGIN * 2;

   
                                                                           
  
                                                                                          
                                                    
   
export const FOOTER_BAND = 20;

                                                                                
export const FOOTER_Y = PAGE_HEIGHT - BOTTOM_MARGIN - FOOTER_BAND;

   
                                                        
  
                                                                              
   
export const TABLE_ROW_HEIGHT = 14;

   
                                                  
  
                                                                                       
                                                                                      
   
export const BLOCK_AFTER_TABLE = 150;

   
                                    
  
                                                                                        
                                                 
   
export const MONEY_BLOCK = 90;

   
                                                                                  
  
                                                                 
   
export const TABLE_BOTTOM = PAGE_HEIGHT - BOTTOM_MARGIN - BLOCK_AFTER_TABLE;

   
                                                   
  
                                                                                          
                                                      
   
export function linesThatFit(from: number): number {
  const room = TABLE_BOTTOM - from;
  if (room < TABLE_ROW_HEIGHT) {
    return 0;
  }
  return Math.floor(room / TABLE_ROW_HEIGHT);
}

   
                              
  
                                                                                         
                                                                                         
                   
   
export interface TypeRole {
                                         
  readonly page: number;
                                         
  readonly file: number;
}

export const TYPE_SCALE = {
  title: { page: 22, file: 18 },
                                                                 
  heading: { page: 11, file: 7 },
  body: { page: 14, file: 9 },
  tableBody: { page: 12, file: 7 },
                                
  tableHeader: { page: 11, file: 6.5 },
  note: { page: 11, file: 7 },
} as const satisfies Record<string, TypeRole>;

   
                                          
  
                                                                                     
                                                        
   
export type TypeRoleName = keyof typeof TYPE_SCALE;
