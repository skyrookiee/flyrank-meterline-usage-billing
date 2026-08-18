import { createHmac } from 'node:crypto';
import type { Clock } from '../clock';

   
                    
  
                                                                                          
                                                                                            
                                                                      
  
                                                                                   
                                                                                        
                  
   

export interface AccessTokenClaims {
  readonly sub: string;
  readonly tid: string;
  readonly role: string;
  readonly iat: number;
  readonly exp: number;
}

export interface IssuedToken {
  readonly token: string;
  readonly expiresIn: number;
}

export class AccessTokenIssuer {
  constructor(
    private readonly secret: string,
    private readonly lifetimeSeconds: number,
    private readonly clock: Clock,
  ) {}

  issue(userId: string, tenantId: string, role: string): IssuedToken {
    const issuedAt = Math.floor(this.clock.now().getTime() / 1000);
    const claims: AccessTokenClaims = {
      sub: userId,
      tid: tenantId,
      role,
      iat: issuedAt,
      exp: issuedAt + this.lifetimeSeconds,
    };

    const head = encodePart({ alg: 'HS256', typ: 'JWT' });
    const body = encodePart(claims);
    const signature = sign(`${head}.${body}`, this.secret);

    return { token: `${head}.${body}.${signature}`, expiresIn: this.lifetimeSeconds };
  }
}

function encodePart(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function sign(value: string, secret: string): string {
  return createHmac('sha256', secret).update(value).digest('base64url');
}
