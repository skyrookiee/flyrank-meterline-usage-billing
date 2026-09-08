   
                                                           
  
                                                                                   
          
   

import { join } from 'node:path';

   
                                                     
  
                                                                                                
                                                                                               
       
   

export const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
export const OTHER_SECRET = 'meterline-test-signing-secret-value-9999';
export const LIFETIME = 86_400;
export const projectRoot = join(__dirname, '..', '..');
export const MIGRATIONS = join(projectRoot, 'db', 'migrations');

export const PASSWORD = 'correct horse battery staple';

export interface SessionBody {
  readonly accessToken: string;
  readonly user: { readonly id: string; readonly email: string };
  readonly tenant: { readonly id: string; readonly name: string; readonly slug: string };
  readonly subscription: { readonly planCode: string };
}

export interface MeterBody {
  readonly usageEvent: { readonly id: string; readonly costNano: number; readonly costUsd: string };
  readonly usage: {
    readonly apiCall: {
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
    readonly details?: Record<string, unknown>;
  };
}

export class TestClock {
  constructor(private instant: Date) {}

  now(): Date {
    return this.instant;
  }
}
