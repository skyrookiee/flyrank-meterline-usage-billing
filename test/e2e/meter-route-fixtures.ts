   
                                                           
  
                                                                                   
          
   

import { join } from 'node:path';

   
                                             
  
                                                                                             
                                                                                                
                                                                                                
             
   

export const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
export const projectRoot = join(__dirname, '..', '..');
export const MIGRATIONS = join(projectRoot, 'db', 'migrations');

export const PASSWORD = 'correct horse battery staple';
export const ADDRESS = 'metered@example.com';
export const TENANT_NAME = 'Metered Co';

export interface SessionBody {
  readonly accessToken: string;
  readonly user: { readonly id: string; readonly email: string };
  readonly tenant: { readonly id: string; readonly name: string; readonly slug: string };
  readonly subscription: {
    readonly planCode: string;
    readonly currentPeriodStart: string;
    readonly currentPeriodEnd: string;
  };
}

export interface MeterBody {
  readonly usageEvent: {
    readonly id: string;
    readonly dimension: string;
    readonly quantity: number;
    readonly costNano: number;
    readonly costUsd: string;
    readonly periodStart: string;
    readonly periodEnd: string;
    readonly idempotencyKey: string;
    readonly createdAt: string;
  };
  readonly usage: {
    readonly apiCall: {
      readonly used: number;
      readonly limit: number;
      readonly remaining: number;
      readonly costNano: number;
      readonly costUsd: string;
    };
    readonly aiToken: {
      readonly used: number;
      readonly limit: number;
      readonly remaining: number;
      readonly costNano: number;
      readonly costUsd: string;
    };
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
