   
                                                                
  
                                                                                        
                  
  
                                                                                       
                                                                                    
                                
  
                                                                                        
                                                                                         
                                                                                          
                                
  
                                                                           
   

                                                                            
const MARKUP = /[&<>"']/g;

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const FORMULA = /^[=+\-@\t\r]/;

                                                         
const NEEDS_QUOTES = /[",\r\n]/;

   
                                                 
  
                                                                             
   
export function escapeHtml(value: string): string {
  return value.replace(MARKUP, (character) => ENTITIES[character] ?? character);
}

   
                                                  
  
                                                                                          
                                                                                  
                                                                                    
   
export function escapeCell(value: string): string {
  const guarded = FORMULA.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}
