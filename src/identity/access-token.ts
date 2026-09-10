import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Clock } from '../clock';
import { ServiceError } from '../errors/service-error';

   
                    
  
                                                                                               
                                                                                          
                                                                                            
                                                                                             
                                     
  
                                                                                               
                                                                                              
                                                                                           
                                            
  
                                                                                               
                                                                         
   

   
                                    
  
                                                                                        
                                                                                  
   
export type UserRole = 'owner' | 'member' | 'service';

export interface AccessTokenClaims {
  readonly sub: string;
  readonly tid: string;
  readonly role: string;
                                                               
  readonly iat: number;
                                                            
  readonly exp: number;
}

export interface VerifiedToken {
  readonly sub: string;
  readonly tid: string;
  readonly role: UserRole;
  readonly iat: number;
  readonly exp: number;
}

export interface IssuedToken {
  readonly token: string;
  readonly expiresIn: number;
}

export class AccessTokenService {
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

     
                                                
    
                                                                                              
                                                                                          
                                                                                         
                                              
    
                                                                                         
                                         
     
  verify(token: string): VerifiedToken {
    const parts = token.split('.');
    const head = parts[0] ?? '';
    const body = parts[1] ?? '';
    const signature = parts[2] ?? '';

    const expected = sign(`${head}.${body}`, this.secret);
    if (parts.length !== 3 || !sameBytes(signature, expected)) {
      throw invalidToken();
    }

    const claims = readClaims(body);
    const now = Math.floor(this.clock.now().getTime() / 1000);

    const subject = claims['sub'];
    const tenant = claims['tid'];
    const role = claims['role'];
    const issuedAt = claims['iat'];
    const expiresAt = claims['exp'];
    const notBefore = claims['nbf'];

    if (typeof subject !== 'string' || subject === '') {
      throw invalidToken();
    }
    if (typeof tenant !== 'string' || tenant === '') {
      throw invalidToken();
    }
    if (role !== 'owner' && role !== 'member') {
      throw invalidToken();
    }
    if (typeof issuedAt !== 'number' || !Number.isFinite(issuedAt)) {
      throw invalidToken();
    }
    if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt)) {
      throw invalidToken();
    }
    if (now > expiresAt) {
      throw invalidToken();
    }
    if (notBefore !== undefined) {
      if (typeof notBefore !== 'number' || !Number.isFinite(notBefore) || now < notBefore) {
        throw invalidToken();
      }
    }

    return { sub: subject, tid: tenant, role, iat: issuedAt, exp: expiresAt };
  }
}

export function invalidToken(): ServiceError {
  return new ServiceError('UNAUTHORIZED', 'The token did not verify.');
}

function encodePart(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function sign(value: string, secret: string): string {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

                                                                                       
function sameBytes(left: string, right: string): boolean {
  const a = Buffer.from(left, 'utf8');
  const b = Buffer.from(right, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

                                                                                 
function readClaims(body: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    throw invalidToken();
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw invalidToken();
  }

  return parsed as Record<string, unknown>;
}
