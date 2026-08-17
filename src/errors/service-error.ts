import type { ErrorCode, ErrorDetails } from './catalogue';

   
                                       
  
                                                                                      
                                                                    
   
export class ServiceError extends Error {
  readonly code: ErrorCode;
  readonly details: ErrorDetails | undefined;
  readonly headers: Readonly<Record<string, string>> | undefined;

  constructor(
    code: ErrorCode,
    message: string,
    details?: ErrorDetails,
    headers?: Readonly<Record<string, string>>,
  ) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
    this.details = details;
    this.headers = headers;
  }
}
