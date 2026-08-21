   
                              
  
                                                                                             
                                                                                         
                                                                                        
                                                                     
   

export type ValueKind = 'integer' | 'enum' | 'text' | 'url' | 'postgresUrl' | 'directory';

export interface VariableRule {
  readonly name: string;
  readonly mandatory: boolean;
  readonly default?: string;
  readonly kind: ValueKind;
  readonly allowed?: readonly string[];
  readonly min?: number;
  readonly max?: number;
  readonly minLength?: number;
  readonly secret: boolean;
  readonly missingRemedy?: string;
}

export const RULES: readonly VariableRule[] = [
  {
    name: 'PORT',
    mandatory: false,
    default: '3200',
    kind: 'integer',
    min: 1,
    max: 65535,
    secret: false,
  },
  {
    name: 'NODE_ENV',
    mandatory: false,
    kind: 'enum',
    allowed: ['development', 'test', 'production'],
    secret: false,
  },
  {
    name: 'JWT_SECRET',
    mandatory: true,
    kind: 'text',
    minLength: 32,
    secret: true,
    missingRemedy: 'Generate a signing secret with: npm run secrets:generate',
  },
  {
    name: 'LOG_LEVEL',
    mandatory: false,
    default: 'info',
    kind: 'enum',
    allowed: ['debug', 'info', 'warn', 'error'],
    secret: false,
  },
  {
    name: 'SHUTDOWN_TIMEOUT_MS',
    mandatory: false,
    default: '10000',
    kind: 'integer',
    min: 1,
    secret: false,
  },
  {
    name: 'SESSION_TTL_HOURS',
    mandatory: false,
    default: '24',
    kind: 'integer',
    min: 1,
    secret: false,
  },
  {
    name: 'ARGON2_MEMORY_KIB',
    mandatory: false,
    default: '19456',
    kind: 'integer',
    min: 1,
    secret: false,
  },
  {
    name: 'ARGON2_ITERATIONS',
    mandatory: false,
    default: '2',
    kind: 'integer',
    min: 1,
    secret: false,
  },
  {
    name: 'ARGON2_PARALLELISM',
    mandatory: false,
    default: '1',
    kind: 'integer',
    min: 1,
    secret: false,
  },
  {
    name: 'DATABASE_URL',
    mandatory: true,
    kind: 'postgresUrl',
    secret: true,
    missingRemedy:
      'Set DATABASE_URL to the connection string of the database, as an absolute postgresql:// URL',
  },
  {
    name: 'MIGRATIONS_DIR',
    mandatory: true,
    kind: 'directory',
    secret: false,
    missingRemedy:
      'Set MIGRATIONS_DIR to the directory the migrations are read from, as a readable directory',
  },
  {
    name: 'DATABASE_POOL_MAX',
    mandatory: false,
    default: '10',
    kind: 'integer',
    min: 1,
    secret: false,
  },
  {
    name: 'DATABASE_STATEMENT_TIMEOUT_MS',
    mandatory: true,
    kind: 'integer',
    min: 1,
    secret: false,
    missingRemedy:
      'Set DATABASE_STATEMENT_TIMEOUT_MS to how long a single statement may run, as an integer of at least 1',
  },
  {
    name: 'OPENAI_BASE_URL',
    mandatory: false,
    kind: 'url',
    secret: false,
  },
  {
    name: 'OPENAI_API_KEY',
    mandatory: false,
    kind: 'text',
    secret: true,
  },
  {
    name: 'OPENAI_MODEL',
    mandatory: false,
    kind: 'text',
    secret: false,
  },
  {
    name: 'OPENAI_REASONING_EFFORT',
    mandatory: false,
    kind: 'enum',
    allowed: ['low', 'medium', 'high', 'xhigh', 'max'],
    secret: false,
  },
  {
    name: 'MAX_OUTPUT_TOKENS',
    mandatory: false,
    kind: 'integer',
    min: 1,
    secret: false,
  },
  {
    name: 'AI_TRANSPORT',
    mandatory: false,
    default: 'responses',
    kind: 'enum',
    allowed: ['responses', 'chat', 'auto'],
    secret: false,
  },
  {
    name: 'AI_TIMEOUT_MS',
    mandatory: false,
    default: '30000',
    kind: 'integer',
    min: 1,
    secret: false,
  },
  {
    name: 'AI_MAX_CONCURRENCY_PER_TENANT',
    mandatory: false,
    default: '4',
    kind: 'integer',
    min: 1,
    secret: false,
  },
  {
    name: 'AI_MAX_PROMPT_CHARS',
    mandatory: false,
    default: '8000',
    kind: 'integer',
    min: 1,
    secret: false,
  },
  {
    name: 'STRIPE_SECRET_KEY',
    mandatory: true,
    kind: 'text',
    secret: true,
    missingRemedy:
      'Set STRIPE_SECRET_KEY to the payment provider credential, as a non-empty value. The service refuses to start without it because it cannot reach the payment provider.',
  },
  {
    name: 'STRIPE_WEBHOOK_SECRET',
    mandatory: true,
    kind: 'text',
    secret: true,
    missingRemedy:
      'Set STRIPE_WEBHOOK_SECRET to the key the payment provider signs its events with, as a non-empty value. The service refuses to start without it because it cannot tell a genuine event from a forgery.',
  },
  {
    name: 'STRIPE_HOST',
    mandatory: true,
    kind: 'text',
    secret: false,
    missingRemedy: 'Set STRIPE_HOST to the payment provider host, as a non-empty value.',
  },
  {
    name: 'STRIPE_PORT',
    mandatory: true,
    kind: 'integer',
    min: 1,
    max: 65535,
    secret: false,
    missingRemedy: 'Set STRIPE_PORT to the port the payment provider listens on.',
  },
  {
    name: 'STRIPE_PROTOCOL',
    mandatory: true,
    kind: 'enum',
    allowed: ['http', 'https'],
    secret: false,
    missingRemedy: 'Set STRIPE_PROTOCOL to http or https, as the payment provider is reached.',
  },
  {
    name: 'WEBHOOK_TARGET_URL',
    mandatory: false,
    default: 'http://localhost:3200/v1/webhooks/stripe',
    kind: 'url',
    secret: false,
  },
  {
    name: 'STRIPE_PLAN_PRICE_ID_PRO',
    mandatory: true,
    kind: 'text',
    secret: false,
    missingRemedy:
      'Set STRIPE_PLAN_PRICE_ID_PRO to the price identifier the payment provider charges for the higher plan, as a non-empty value.',
  },
  {
    name: 'STRIPE_WEBHOOK_TOLERANCE_SECONDS',
    mandatory: false,
    default: '300',
    kind: 'integer',
    min: 1,
    secret: false,
  },
  {
    name: 'PUBLIC_BASE_URL',
    mandatory: true,
    kind: 'url',
    secret: false,
    missingRemedy:
      'Set PUBLIC_BASE_URL to the address a customer is sent back to after a checkout, as an absolute http or https URL.',
  },
  {
    name: 'PAYMENT_TIMEOUT_MS',
    mandatory: false,
    default: '15000',
    kind: 'integer',
    min: 1,
    secret: false,
  },
];

                                                            
export function expectation(rule: VariableRule): string {
  switch (rule.kind) {
    case 'integer': {
      if (rule.min !== undefined && rule.max !== undefined) {
        return `an integer between ${rule.min} and ${rule.max}`;
      }
      if (rule.min !== undefined) {
        return `an integer of at least ${rule.min}`;
      }
      if (rule.max !== undefined) {
        return `an integer of at most ${rule.max}`;
      }
      return 'an integer';
    }
    case 'enum':
      return `one of: ${rule.allowed?.join(', ') ?? ''}`;
    case 'text':
      return rule.minLength === undefined
        ? 'a non-empty value'
        : `a value of at least ${rule.minLength} characters`;
    case 'url':
      return 'an absolute http or https URL';
    case 'postgresUrl':
      return 'an absolute postgresql:// URL';
    case 'directory':
      return 'a readable directory path';
  }
}

                                                                          
export function remedy(rule: VariableRule): string {
  if (rule.missingRemedy !== undefined) {
    return rule.missingRemedy;
  }
  return `Set ${rule.name} to ${expectation(rule)}.`;
}
