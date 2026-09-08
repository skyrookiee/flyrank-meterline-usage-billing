   
                                                            
  
                                                                                   
          
   

import { join } from 'node:path';

   
                                             
  
                                                                                                
                                                                                                
                                                                                              
   

export const projectRoot = join(__dirname, '..', '..');
export const MIGRATIONS = join(projectRoot, 'db', 'migrations');

export const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
export const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

export interface Row {
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
}

export interface Stored {
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly computedAt: Date;
}

                                                                                              
export interface TableCounts {
  readonly tenants: number;
  readonly users: number;
  readonly subscriptions: number;
  readonly plans: number;
  readonly usage_events: number;
  readonly usage_rollups: number;
  readonly job_runs: number;
  readonly alerts: number;
  readonly schema_migrations: number;
}

                                                                       
export function without(row: Stored): Omit<Stored, 'computedAt'> {
  return { dimension: row.dimension, quantity: row.quantity, costNano: row.costNano };
}

   
                                             
  
                                                                                              
                                                                                                 
   
export function toInstant(value: unknown): Date {
  return value instanceof Date ? value : new Date(String(value));
}
