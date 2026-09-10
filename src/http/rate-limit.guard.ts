import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { principalOf } from '../identity/principal';
import { isPublicRoute } from '../identity/public-routes';
import { routeOf } from './request-line';
import { writeLog } from '../logging/logger';
import { rateLimitRefusal } from './rate-limit';
import { RateLimiter } from './rate-limit';

   
                        
  
                                                                                         
                                                                          
  
                                                                                        
                                                                                         
                     
   
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private readonly limiter: RateLimiter) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    if (isPublicRoute(request.method, request.path)) {
      return true;
    }

    const principal = principalOf(request);
    const decision = this.limiter.consume(`${principal.tenantId}:${principal.userId}`);

    if (!decision.allowed) {
      writeLog('warn', 'rate.limit', {
        route: routeOf(request),
        method: request.method,
        status: 429,
        outcome: 'refused',
      });
      throw rateLimitRefusal(decision);
    }

    return true;
  }
}
