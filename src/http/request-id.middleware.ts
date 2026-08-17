import { Injectable } from '@nestjs/common';
import type { NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { degradedBody } from '../health/health.service';
import { HEALTH_ROUTES } from '../health/health.module';
import { ServiceState } from '../health/service-state';
import { createRequestContext, REQUEST_ID_HEADER, runWithRequest } from './request-context';
import { acceptRequestId, generateRequestId } from './request-id';
import { buildRequestLine, writeRequestLine } from './request-line';

   
                                                                
  
                                                                                         
                                                                                       
   
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  constructor(private readonly state: ServiceState) {}

  use(request: Request, response: Response, next: NextFunction): void {
    const requestId = acceptRequestId(request.header(REQUEST_ID_HEADER)) ?? generateRequestId();
    const context = createRequestContext(requestId);
    const startedAt = Date.now();

    response.setHeader(REQUEST_ID_HEADER, requestId);

                                                                                        
                                                                                      
                               
    const refused = this.state.isDraining() && !isProbe(request.path);

    let counted = false;
    if (!refused) {
      this.state.requestStarted();
      counted = true;
    }

    const settle = (): void => {
      if (!counted) {
        return;
      }
      counted = false;
      this.state.requestFinished();
    };

                                                                                    
                                        
                                                                                         
                                                                                       
                                     
    response.on('finish', () => {
      writeRequestLine(context, buildRequestLine(request, response.statusCode, startedAt));
      settle();
    });
    response.on('close', settle);

    if (refused) {
      response.status(503).json(degradedBody());
      return;
    }

    runWithRequest(context, next);
  }
}

                                                                      
function isProbe(path: string): boolean {
  const withoutTrailingSlash = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  return HEALTH_ROUTES.includes(withoutTrailingSlash);
}
