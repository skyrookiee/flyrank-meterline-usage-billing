   
                                                                 
  
                                                                                   
          
   

import { join } from 'node:path';

   
                                                            
  
                                                                                            
                                                                                             
                                                                      
   

export const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
export const LIFETIME = 86_400;
export const projectRoot = join(__dirname, '..', '..');
export const MIGRATIONS = join(projectRoot, 'db', 'migrations');

export const PASSWORD = 'correct horse battery staple';

export interface SessionBody {
  readonly accessToken: string;
  readonly user: { readonly id: string; readonly email: string; readonly role: string };
  readonly tenant: {
    readonly id: string;
    readonly name: string;
    readonly slug: string;
    readonly status: string;
  };
  readonly subscription: {
    readonly planCode: string;
    readonly status: string;
    readonly currentPeriodStart: string;
    readonly currentPeriodEnd: string;
    readonly cancelAtPeriodEnd: boolean;
  };
}

export interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: {
      readonly fields?: readonly { readonly field: string; readonly reason: string }[];
    };
  };
}

export class TestClock {
  constructor(private instant: Date) {}

  now(): Date {
    return this.instant;
  }
}

export interface StoredRow {
  readonly user_id: string;
  readonly email: string;
  readonly role: string;
  readonly user_tenant_id: string;
  readonly tenant_name: string;
  readonly tenant_slug: string;
  readonly tenant_status: string;
  readonly plan_code: string;
  readonly subscription_status: string;
  readonly current_period_start: Date;
  readonly current_period_end: Date;
  readonly cancel_at_period_end: boolean;
  readonly subscription_tenant_id: string;
}
