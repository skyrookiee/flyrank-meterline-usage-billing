import { Injectable } from '@nestjs/common';
import type { NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { generateRequestId, REQUEST_ID_HEADER, runWithRequestId } from './request-context';

   
                                                                 
  
                                                                                         
   
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(_request: Request, response: Response, next: NextFunction): void {
    const requestId = generateRequestId();
    response.setHeader(REQUEST_ID_HEADER, requestId);
    runWithRequestId(requestId, next);
  }
}
