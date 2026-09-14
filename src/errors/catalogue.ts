   
                       
  
                                                                                             
                                                                                         
                                    
   

export const ERROR_CATALOGUE = {
  VALIDATION_ERROR: 400,
  MISSING_IDEMPOTENCY_KEY: 400,
  INVALID_IDEMPOTENCY_KEY: 400,
  INVALID_PLAN: 400,
  PROMPT_TOO_LONG: 400,
  INVALID_SIGNATURE: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  TENANT_SUSPENDED: 403,
  METHOD_NOT_ALLOWED: 405,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  PLAN_INACTIVE: 402,
  PLAN_LIMIT_EXCEEDED: 402,
  BUDGET_EXCEEDED: 402,
  NOT_FOUND: 404,
  USER_EXISTS: 409,
  IDEMPOTENCY_KEY_CONFLICT: 409,
  QUOTA_EXHAUSTED: 429,
  AI_CONCURRENCY_LIMIT: 429,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  PROVIDER_ERROR: 502,
  PAYMENT_PROVIDER_ERROR: 502,
  PROVIDER_UNAVAILABLE: 503,
  PROVIDER_TIMEOUT: 504,
} as const;

export type ErrorCode = keyof typeof ERROR_CATALOGUE;

export interface FieldError {
  readonly field: string;
  readonly reason: string;
}

export type UsageDimension = 'api_call' | 'ai_token';

   
                                            
  
                                                                                             
                                   
   
export interface ErrorDetails {
  readonly fields?: readonly FieldError[];
  readonly planCode?: string;
  readonly limit?: number;
  readonly reason?: string;
  readonly status?: string;
  readonly plan?: string;
  readonly scope?: 'address' | 'source';
  readonly cause?: string;
  readonly providerStatus?: number;
  readonly dimension?: UsageDimension;
  readonly used?: number;
  readonly remaining?: number;
  readonly reserved?: number;
  readonly upgradeAvailable?: boolean;
  readonly requiredPlan?: string;
  readonly periodStart?: string;
  readonly periodEnd?: string;
  readonly resetAt?: string;
  readonly retryAfterSeconds?: number;
}

export interface ErrorResponseBody {
  readonly error: {
    readonly code: ErrorCode;
    readonly message: string;
    readonly requestId: string;
    readonly details?: ErrorDetails;
  };
}

   
                           
  
                                                                                         
                                                                                     
   
export function buildErrorBody(
  code: ErrorCode,
  message: string,
  requestId: string,
  details?: ErrorDetails,
): ErrorResponseBody {
  if (details === undefined) {
    return { error: { code, message, requestId } };
  }
  return { error: { code, message, requestId, details } };
}
