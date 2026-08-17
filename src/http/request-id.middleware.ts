import { Injectable } from '@nestjs/common';
import type { NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { createRequestContext, REQUEST_ID_HEADER, runWithRequest } from './request-context';
import { acceptRequestId, generateRequestId } from './request-id';
import { buildRequestLine, writeRequestLine } from './request-line';

   
                                                                
  
                                                                                         
                                                                                       
   
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(request: Request, response: Response, next: NextFunction): void {
    const requestId = acceptRequestId(request.header(REQUEST_ID_HEADER)) ?? generateRequestId();
    const context = createRequestContext(requestId);
    const startedAt = Date.now();

    response.setHeader(REQUEST_ID_HEADER, requestId);

                                                                                    
                                        
                                                                                         
                                                                                       
                                     
    response.on('finish', () => {
      writeRequestLine(context, buildRequestLine(request, response.statusCode, startedAt));
    });

    runWithRequest(context, next);
  }
}
