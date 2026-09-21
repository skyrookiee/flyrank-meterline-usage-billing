   
                                          
  
                                                                                      
                                                                                     
                                                                                     
                                                                                       
                                                    
  
                                                                                         
                                                                        
   

import type { PeriodBounds } from './usage-report-types';

   
                                                          
  
                                                                                         
                                                                                     
                                                                                       
                                                                                    
   
export const REPORT_SCHEMA_VERSION = '3.1';

export const REPORT_CURRENCY = 'USD';

   
                                                                                  
  
                                                                                     
                                                                                     
                                                                                        
                                       
   
export function percentUsed(used: number, limit: number): number {
  if (limit <= 0) {
    return 0;
  }
  return Math.floor((used * 1000) / limit) / 10;
}

   
                                                  
  
                                                                                     
                                                                                        
         
   
export function periodCode(period: PeriodBounds): string {
  const start = period.start;
  const year = start.getUTCFullYear();
  const month = String(start.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export interface ReportLinks {
  readonly self: string;
  readonly events: string;
  readonly statement: string;
                                                          
  readonly invoice: string;
}

   
                         
  
                                                                                       
                                                                                       
                                                                   
   
export function reportLinks(period: PeriodBounds): ReportLinks {
  const code = periodCode(period);
  return {
    self: `/v1/usage?period=${code}`,
    events: '/v1/usage/events?limit=25',
    statement: `/v1/statements?period=${code}`,
    invoice: `/v1/invoices?period=${code}`,
  };
}
