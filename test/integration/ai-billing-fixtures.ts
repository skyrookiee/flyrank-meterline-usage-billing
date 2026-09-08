   
                                                          
  
                                                                                   
          
   

import { join } from 'node:path';

   
                                                         
  
                                                                                             
                                                                                          
                                                                                              
                                             
   

export const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
export const PROVIDER_BASE = 'https://provider.invalid/v1';
export const PROVIDER_KEY = 'meterline-test-provider-key-value-0001';
export const MODEL = 'MiniMax-M3.1-Flash';

export const projectRoot = join(__dirname, '..', '..');
export const MIGRATIONS = join(projectRoot, 'db', 'migrations');
export const PASSWORD = 'correct horse battery staple';

export interface SessionBody {
  readonly accessToken: string;
  readonly tenant: { readonly id: string };
}

export interface GenerateBody {
  readonly completion: {
    readonly content: string;
    readonly reasoningContent: string | null;
    readonly finishReason: string;
    readonly model: string;
    readonly providerRequestId: string | null;
  };
  readonly usage: {
    readonly inputTokens: number;
    readonly cachedInputTokens: number;
    readonly outputTokens: number;
    readonly reasoningTokens?: number;
    readonly reasoningReported: boolean;
  };
  readonly cost: {
    readonly costNano: number;
    readonly costUsd: string;
    readonly breakdown: Record<string, number>;
  };
  readonly usageEvent: {
    readonly id: string;
    readonly dimension: string;
    readonly quantity: number;
    readonly costNano: number;
    readonly periodStart: string;
    readonly periodEnd: string;
    readonly idempotencyKey: string;
    readonly createdAt: string;
  };
}

export interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
  };
}
