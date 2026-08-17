import { ArgumentsHost, Catch, HttpException } from '@nestjs/common';
import type { ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import { buildErrorBody, ERROR_CATALOGUE } from './catalogue';
import type { ErrorCode, ErrorDetails, FieldError } from './catalogue';
import { ServiceError } from './service-error';
import {
  createRequestContext,
  currentRequestContext,
  REQUEST_ID_HEADER,
} from '../http/request-context';
import { generateRequestId } from '../http/request-id';
import { buildRequestLine, writeRequestLine } from '../http/request-line';

interface Translated {
  readonly status: number;
  readonly code: ErrorCode;
  readonly message: string;
  readonly details: ErrorDetails | undefined;
  readonly headers: Readonly<Record<string, string>> | undefined;
  readonly internalDetail: string | undefined;
}

   
                                              
  
                                                                                       
                                                                                            
                                                                               
   
@Catch()
export class ErrorContractFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const failure = this.translate(exception);

                                                                                       
                                                                                           
    const known = currentRequestContext();
    const context = known ?? createRequestContext(generateRequestId());
    context.errorCode = failure.code;
    if (failure.internalDetail !== undefined) {
      context.detail = failure.internalDetail;
    }

    for (const [name, value] of Object.entries(failure.headers ?? {})) {
      response.setHeader(name, value);
    }

                                                                                           
                                                                                           
                                             
    response.setHeader(REQUEST_ID_HEADER, context.requestId);
    response.status(failure.status);

    if (known === undefined) {
                                                                                    
                                                                                            
                                                                                        
      writeRequestLine(
        context,
        buildRequestLine(http.getRequest<Request>(), response.statusCode, Date.now()),
      );
    }

    response.json(
      buildErrorBody(failure.code, failure.message, context.requestId, failure.details),
    );
  }

  private translate(exception: unknown): Translated {
    if (exception instanceof ServiceError) {
      return {
        status: ERROR_CATALOGUE[exception.code],
        code: exception.code,
        message: exception.message,
        details: exception.details,
        headers: exception.headers,
        internalDetail: undefined,
      };
    }

    if (exception instanceof URIError) {
      return {
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'The request failed validation.',
        details: {
          fields: [{ field: 'path', reason: 'The request target could not be decoded.' }],
        },
        headers: undefined,
        internalDetail: undefined,
      };
    }

    if (exception instanceof HttpException) {
      if (exception.getStatus() === 404) {
        return {
          status: 404,
          code: 'NOT_FOUND',
          message: 'The requested resource does not exist.',
          details: undefined,
          headers: undefined,
          internalDetail: undefined,
        };
      }

      if (exception.getStatus() === 400) {
        return {
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'The request failed validation.',
          details: { fields: fieldsOf(exception) },
          headers: undefined,
          internalDetail: undefined,
        };
      }
    }

    return {
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'The service could not complete the request.',
      details: undefined,
      headers: undefined,
      internalDetail: describe(exception),
    };
  }
}

function fieldsOf(exception: HttpException): readonly FieldError[] {
  const response = exception.getResponse();
  if (typeof response === 'object' && response !== null) {
    const message = (response as { message?: unknown }).message;
    if (Array.isArray(message)) {
      return message.map((item) => ({ field: 'body', reason: String(item) }));
    }
  }
  return [{ field: 'request', reason: 'The request could not be read.' }];
}

                                                                                        
function describe(exception: unknown): string {
  if (exception instanceof Error) {
    return exception.stack ?? `${exception.name}: ${exception.message}`;
  }
  return `A non-error value was thrown: ${String(exception)}`;
}
