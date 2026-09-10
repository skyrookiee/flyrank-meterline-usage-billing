import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ServiceError } from '../errors/service-error';
import { routeOf } from '../http/request-line';
import { writeLog } from '../logging/logger';
import { AccessTokenService, invalidToken } from './access-token';
import { ApiKeyService } from './api-key-service';
import { isApiKey } from './api-key-store';
import { attachPrincipal, principalOfToken } from './principal';
import { isPublicRoute } from './public-routes';

   
                            
  
                                                                                           
                                                                                              
                                                                     
  
                                                                                       
                                                                           
  
                                                                                            
                                                                              
  
                                                                                          
                                                                                          
                                                            
  
                                                                                          
                                                      
   
@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(
    private readonly tokens: AccessTokenService,
    private readonly keys?: ApiKeyService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    if (isPublicRoute(request.method, request.path)) {
      return true;
    }

    const token = readBearerToken(request);
    if (token === undefined) {
      throw this.refuse(request);
    }

                                                                                         
                                                                           
    if (this.keys !== undefined && isApiKey(token)) {
      const key = await this.keys.resolve(token);
      if (key === undefined) {
        throw this.refuse(request);
      }
      attachPrincipal(request, {
        userId: key.id,
        tenantId: key.tenantId,
        role: 'service',
        issuedAt: Math.floor(key.createdAt.getTime() / 1000),
        expiresAt: Number.MAX_SAFE_INTEGER,
      });
      return true;
    }

    try {
      const claims = this.tokens.verify(token);
      attachPrincipal(request, principalOfToken(claims));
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
