   
                                                            
  
                                                                                   
          
   

import { createHmac } from 'node:crypto';
import { join } from 'node:path';

   
                                                                                  
  
                                                                                            
                                                                                              
         
   

export const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
export const projectRoot = join(__dirname, '..', '..');
export const MIGRATIONS = join(projectRoot, 'db', 'migrations');

export const PAYLOAD = {
  email: 'ada@example.com',
  password: 'correct horse battery staple',
  tenantName: 'Ada Analytics',
};

export interface RegistrationBody {
  readonly accessToken: string;
  readonly tokenType: string;
  readonly expiresIn: number;
  readonly user: { readonly id: string; readonly email: string; readonly role: string };
  readonly tenant: { readonly id: string; readonly name: string; readonly slug: string };
  readonly subscription: {
    readonly planCode: string;
    readonly status: string;
    readonly currentPeriodStart: string;
    readonly currentPeriodEnd: string;
  };
}

export interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: { readonly fields?: readonly { field: string; reason: string }[] };
  };
}

   
                                                                   
  
                                                                                             
                                              
   
export function claimsOf(token: string, secret: string): Record<string, unknown> {
  const parts = token.split('.');
  const head = parts[0] as string;
  const body = parts[1] as string;
  const signature = parts[2] as string;

  expect(signature).toBe(
    createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url'),
  );

  return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
}
