import type { LogLevel } from '../config/configuration';
import { writeLog } from '../logging/logger';
import type { RequestContext } from './request-context';
import { runWithRequest } from './request-context';
import type { Request } from 'express';

   
                                      
  
                                                                                         
                                      
   

export interface RequestLine {
  readonly method: string;
  readonly route: string;
  readonly status: number;
  readonly durationMs: number;
}

   
                         
  
                                                                                      
                                                                                     
                                            
   
export function levelForStatus(status: number): LogLevel {
  if (status === 502 || status === 503 || status === 504) {
    return 'warn';
  }
  if (status >= 500) {
    return 'error';
  }
  if (status === 402 || status === 429) {
    return 'warn';
  }
  return 'info';
}

export function buildRequestLine(
  request: Request | undefined,
  status: number,
  startedAt: number,
): RequestLine {
  return {
    method: request?.method ?? 'UNKNOWN',
    route: routeOf(request),
    status,
    durationMs: Date.now() - startedAt,
  };
}

                                                                                 
export function writeRequestLine(context: RequestContext, line: RequestLine): void {
                                                                                     
                                                                                      
                                       
  runWithRequest(context, () => {
    writeLog(levelForStatus(line.status), 'http.request', {
      method: line.method,
      route: line.route,
      status: line.status,
      durationMs: line.durationMs,
      ...(context.errorCode === undefined ? {} : { errorCode: context.errorCode }),
      ...(context.detail === undefined ? {} : { detail: context.detail }),
      ...(context.idempotencyKey === undefined ? {} : { idempotencyKey: context.idempotencyKey }),
      ...(context.fingerprint === undefined ? {} : { fingerprint: context.fingerprint }),
    });
  });
}

   
                                         
  
                                                                                         
                                                                                       
                                                    
   
export function routeOf(request: Request | undefined): string {
  const matched = matchedRoute(request);
  if (matched !== undefined && !matched.includes('*') && !matched.includes('{')) {
    return matched;
  }
  return request?.path ?? 'unknown';
}

function matchedRoute(request: Request | undefined): string | undefined {
  const route: unknown = request?.route;
  if (typeof route !== 'object' || route === null || !('path' in route)) {
    return undefined;
  }
  const path: unknown = route.path;
  return typeof path === 'string' ? path : undefined;
}
