   
                        
  
                                                                                           
                                                                                             
                                                           
   

export const REDACTED = '[redacted]';

export const SENSITIVE_KEYS: ReadonlySet<string> = new Set([
                                           
  'jwtSecret',
  'databaseUrl',
  'openaiApiKey',
  'stripeSecretKey',
  'stripeWebhookSecret',
  'JWT_SECRET',
  'DATABASE_URL',
  'OPENAI_API_KEY',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'password',
  'passwordHash',
  'password_hash',
  'secret',
  'token',
  'authorization',
  'apiKey',
  'api_key',
]);

export function redact(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redact);
  }

  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = SENSITIVE_KEYS.has(key) ? REDACTED : redact(item);
    }
    return result;
  }

  return value;
}
