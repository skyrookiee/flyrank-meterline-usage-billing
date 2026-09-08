   
                                                                
  
                                                                                   
          
   

import { join } from 'node:path';

   
                                                       
  
                                                                                              
                                                                                   
   

export const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
export const projectRoot = join(__dirname, '..', '..');
export const MIGRATIONS = join(projectRoot, 'db', 'migrations');

                                                             
export const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
export const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');
