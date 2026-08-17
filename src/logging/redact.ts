import { sanitise } from './sanitise';

   
                        
  
                                                                                            
                                                                                             
                                                           
  
                                                                                   
                                        
   

export const REDACTED = '[REDACTED]';

export const SENSITIVE_KEYS: ReadonlySet<string> = new Set([
                                           
  'jwtsecret',
  'databaseurl',
  'openaiapikey',
  'stripesecretkey',
  'stripewebhooksecret',
  'jwt_secret',
  'database_url',
  'postgres_password',
  'openai_api_key',
  'stripe_secret_key',
  'stripe_webhook_secret',
  'password',
  'passwordhash',
  'password_hash',
  'secret',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'apikey',
  'api_key',
  'signature',
  'webhooksignature',
]);

                                                                            
export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.has(key.toLowerCase());
}

   
                               
  
                                                                                         
                                                                            
   
export function redact(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redact);
  }

  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = isSensitiveKey(key) ? REDACTED : redact(item);
    }
    return result;
  }

  if (typeof value === 'string') {
    return sanitise(value);
  }

  return value;
}
