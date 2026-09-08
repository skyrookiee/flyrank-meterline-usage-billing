   
                                                                    
  
                                                                                   
          
   

import { join } from 'node:path';

   
                                                                     
  
                                                                                                 
                                                                                                
                                                                                             
                                                                                                
   

export const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
export const PRICE = 'price_local_plan_pro';
export const LIFETIME = 86_400;

export const projectRoot = join(__dirname, '..', '..');
export const MIGRATIONS = join(projectRoot, 'db', 'migrations');

export const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
export const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

                                                                                          
export const ROUGH_START = new Date('2026-10-01T00:00:00.874Z');
export const ROUGH_END = new Date('2026-11-01T00:00:00.874Z');

export interface SubscriptionRow {
  readonly tenant_id: string;
  readonly plan_code: string;
  readonly status: string;
  readonly provider_customer_id: string | null;
  readonly provider_subscription_id: string | null;
  readonly current_period_start: Date;
  readonly current_period_end: Date;
  readonly cancel_at_period_end: boolean;
  readonly updated_at: Date;
}

export interface AnswerBody {
  readonly received: boolean;
  readonly eventId: string;
  readonly outcome: string;
  readonly duplicate: boolean;
}

export interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: Record<string, unknown>;
  };
}
