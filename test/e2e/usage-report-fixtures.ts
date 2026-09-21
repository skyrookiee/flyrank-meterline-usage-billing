   
                                                            
  
                                                                                   
          
   

import { join } from 'node:path';

   
                                      
  
                                                                                              
                                                                                                
                                                      
   

export const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
export const OTHER_SECRET = 'meterline-test-signing-secret-value-9999';
export const LIFETIME = 86_400;
export const projectRoot = join(__dirname, '..', '..');
export const MIGRATIONS = join(projectRoot, 'db', 'migrations');

export const PASSWORD = 'correct horse battery staple';

export interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

export interface DimensionBody {
  readonly used: number;
  readonly limit: number;
  readonly remaining: number;
  readonly costNano: number;
  readonly costUsd: string;
}

export interface ReportBody {
  readonly period: { readonly start: string; readonly end: string };
  readonly plan: { readonly code: string; readonly name: string };
  readonly dimensions: {
    readonly apiCall: DimensionBody;
    readonly aiToken: DimensionBody;
  };
  readonly totals: {
    readonly costNano: number;
    readonly costUsd: string;
    readonly overageNano: number;
    readonly overageUsd: string;
    readonly currency: string;
  };
  readonly projection: {
    readonly projectedNano: number | null;
    readonly projectedUsd: string | null;
    readonly basis: string;
  };
  readonly budget: {
    readonly limitNano: number;
    readonly usedNano: number;
    readonly remainingNano: number;
    readonly remainingUsd: string;
  };
  readonly generatedAt: string;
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
