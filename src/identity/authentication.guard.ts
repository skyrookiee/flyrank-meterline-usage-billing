import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ServiceError } from '../errors/service-error';
import { routeOf } from '../http/request-line';
import { writeLog } from '../logging/logger';
import { AccessTokenService, invalidToken } from './access-token';
import type { VerifiedToken } from './access-token';
import { isPublicRoute } from './public-routes';

   
                            
  
                                                                                           
                                                                                              
                                                                     
  
                                                                                       
                                                                           
  
                                                                                            
                                                                              
  
                                                                                          
                                                                                          
                                                            
   
@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(private readonly tokens: AccessTokenService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    if (isPublicRoute(request.method, request.path)) {
      return true;
    }

    const token = readBearerToken(request);
    if (token === undefined) {
      throw this.refuse(request);
    }

    try {
      const claims = this.tokens.verify(token);
      attachClaims(request, claims);
      return true;
    } catch (error) {
      if (!(error instanceof ServiceError)) {
        throw error;
      }
      throw this.refuse(request);
    }
  }

     
                     
    
                                                                                               
                                                                                                
                                                                                
    
                                                                                            
                                                                      
     
  private refuse(request: Request): ServiceError {
    writeLog('warn', 'auth.guard', {
      route: routeOf(request),
      method: request.method,
      status: 401,
      outcome: 'refused',
    });
    return invalidToken();
  }
}

                                                                
export interface RequestWithClaims extends Request {
  verifiedClaims?: VerifiedToken;
}

   
                                                               
  
                                                                                           
                                                            
   
export function attachClaims(request: Request, claims: VerifiedToken): void {
  (request as RequestWithClaims).verifiedClaims = claims;
}

                                                                            
export function claimsOf(request: Request): VerifiedToken {
  const claims = (request as RequestWithClaims).verifiedClaims;
  if (claims === undefined) {
    throw invalidToken();
  }
  return claims;
}

   
                                 
  
                                                                                           
                                                                                          
                                                                                            
                           
   
function readBearerToken(request: Request): string | undefined {
  const headers = request.headersDistinct['authorization'];
  if (headers === undefined || headers.length !== 1) {
    return undefined;
  }

  const header = headers[0] ?? '';
  const separator = header.indexOf(' ');
  if (separator < 0) {
    return undefined;
  }

  if (header.slice(0, separator).toLowerCase() !== 'bearer') {
    return undefined;
  }

  const token = header.slice(separator + 1);
  return token === '' ? undefined : token;
}
