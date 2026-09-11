import { Injectable } from '@nestjs/common';
import type { NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { buildErrorBody } from '../errors/catalogue';
import { degradedBody } from '../health/health.service';
import { HEALTH_ROUTES } from '../health/health.module';
import { ServiceState } from '../health/service-state';
import { BILLABLE_ROUTES, isBillableRequest } from '../metering/billable-routes';
import {
  fingerprintOf,
  IDEMPOTENCY_KEY_HEADER,
  inspectIdempotencyKey,
} from '../metering/idempotency';
import { createRequestContext, REQUEST_ID_HEADER, runWithRequest } from './request-context';
import { acceptRequestId, generateRequestId } from './request-id';
import { buildRequestLine, routeOf, writeRequestLine } from './request-line';
import { Metrics } from '../observability/metrics';

   
                                                                
  
                                                                                         
                                                                                       
   
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  constructor(
    private readonly state: ServiceState,
    private readonly metrics: Metrics,
  ) {}

  use(request: Request, response: Response, next: NextFunction): void {
    const requestId = acceptRequestId(request.header(REQUEST_ID_HEADER)) ?? generateRequestId();
    const context = createRequestContext(requestId);
    const startedAt = Date.now();

    response.setHeader(REQUEST_ID_HEADER, requestId);
    writeSecurityHeaders(response);

                                                                                        
                                                                                      
                               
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
      this.metrics.increment('http_requests_total', {
        method: request.method,
        route: routeOf(request),
        status: String(response.statusCode),
      });
      this.metrics.observe('http_request_duration_ms', Date.now() - startedAt, {
        route: routeOf(request),
      });
      settle();
    });
    response.on('close', settle);

    if (refused) {
      response.status(503).json(degradedBody());
      return;
    }

                                                                                         
                                                                                           
                                                                                        
                                                        
    context.fingerprint = fingerprintOf(request.method, request.path, request.body);
    const key = inspectIdempotencyKey(request.header(IDEMPOTENCY_KEY_HEADER));

    if (key.kind === 'invalid') {
      context.errorCode = 'INVALID_IDEMPOTENCY_KEY';
      response
        .status(400)
        .json(
          buildErrorBody(
            'INVALID_IDEMPOTENCY_KEY',
            'The idempotency key cannot be used.',
            context.requestId,
            { fields: [{ field: IDEMPOTENCY_KEY_HEADER, reason: key.reason }] },
          ),
        );
      return;
    }

    if (key.kind === 'absent' && isBillableRequest(BILLABLE_ROUTES, request.method, request.path)) {
      context.errorCode = 'MISSING_IDEMPOTENCY_KEY';
      response.status(400).json(
        buildErrorBody(
          'MISSING_IDEMPOTENCY_KEY',
          'The idempotency key is required.',
          context.requestId,
          {
            fields: [{ field: IDEMPOTENCY_KEY_HEADER, reason: 'The idempotency key is required.' }],
          },
        ),
      );
      return;
    }

    if (key.kind === 'valid') {
      context.idempotencyKey = key.key;
    }

    runWithRequest(context, next);
  }
}

                                                                      
function isProbe(path: string): boolean {
  const withoutTrailingSlash = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  return HEALTH_ROUTES.includes(withoutTrailingSlash);
}

   
                                    
  
                                                                                     
                                                                                    
                            
   
function writeSecurityHeaders(response: Response): void {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  response.removeHeader('X-Powered-By');
}
