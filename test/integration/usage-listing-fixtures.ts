   
                                                             
  
                                                                                   
          
   

import { join } from 'node:path';

   
                                                          
  
                                                                                             
                                                                                               
                                 
   

export const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
export const OTHER_SECRET = 'meterline-test-signing-secret-value-9999';
export const LIFETIME = 86_400;
export const projectRoot = join(__dirname, '..', '..');
export const MIGRATIONS = join(projectRoot, 'db', 'migrations');

export const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
export const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

export const BASE = new Date('2026-10-12T09:00:00.000Z');
export const MINUTE = 60_000;

export interface ListingItem {
  readonly id: string;
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly costUsd: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly idempotencyKey: string;
  readonly createdAt: string;
}

export interface ListingBody {
  readonly items: readonly ListingItem[];
  readonly nextCursor?: string;
  readonly hasMore: boolean;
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
