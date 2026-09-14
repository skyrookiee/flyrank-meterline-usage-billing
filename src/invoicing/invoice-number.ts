   
                                 
  
                                                                                          
                                                                                          
                                                                                         
  
                                                                                         
                                                                                         
                                                                                          
   

export interface InvoiceNumberParts {
                                       
  readonly year: number;
                                                           
  readonly month: number;
  readonly tenant: string;
                                       
  readonly sequence: number;
}

   
                            
  
                                                                                           
                                                                      
   
export function invoiceNumber(parts: InvoiceNumberParts): string {
  const year = String(parts.year).padStart(4, '0');
  const month = String(parts.month).padStart(2, '0');
  const tenant = shortTenant(parts.tenant);
  const sequence = String(parts.sequence).padStart(3, '0');
  return `INV-${year}-${month}-${tenant}-${sequence}`;
}

   
                                
  
                                                                                        
                                                                                       
                                                  
   
export function shortTenant(name: string): string {
  const cleaned = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  return cleaned === '' ? 'TENANT' : cleaned;
}
