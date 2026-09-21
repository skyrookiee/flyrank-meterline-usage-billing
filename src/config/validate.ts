import { accessSync, constants, statSync } from 'node:fs';
import type {
  AiMode,
  AiTransport,
  LogLevel,
  NodeEnvironment,
  PaymentProvider,
  ReasoningEffort,
  ServiceConfiguration,
} from './configuration';
import { Secret } from './configuration';
import { expectation, remedy, RULES } from './contract';
import type { VariableRule } from './contract';

export interface ConfigurationProblem {
  readonly variable: string;
  readonly reason: string;
  readonly remedy: string;
}

export type ValidationResult =
  | { readonly ok: true; readonly config: ServiceConfiguration }
  | { readonly ok: false; readonly problems: readonly ConfigurationProblem[] };

type Resolved = string | number | undefined;

   
                                                                                       
                          
  
                                                                                         
                         
   
export function validateConfiguration(env: NodeJS.ProcessEnv): ValidationResult {
  const problems: ConfigurationProblem[] = [];
  const resolved = new Map<string, Resolved>();

  for (const rule of RULES) {
    const supplied = readValue(env[rule.name]);

    if (supplied === undefined) {
      if (rule.mandatory) {
        problems.push({
          variable: rule.name,
          reason: `${rule.name} is required and must be ${expectation(rule)}.`,
          remedy: remedy(rule),
        });
        continue;
      }
      if (rule.default === undefined) {
        resolved.set(rule.name, undefined);
        continue;
      }
    }

    const raw = supplied ?? rule.default;
    if (raw === undefined) {
      continue;
    }

    const checked = checkValue(rule, raw);
    if (!checked.ok) {
      problems.push({
        variable: rule.name,
        reason: `${rule.name} must be ${expectation(rule)}.`,
        remedy: remedy(rule),
      });
      continue;
    }

    resolved.set(rule.name, checked.value);
  }

  problems.push(...crossRules(resolved));

  if (problems.length > 0) {
    return { ok: false, problems };
  }

  return { ok: true, config: buildConfiguration(resolved) };
}

   
                                                   
  
                                                                                  
                                                                                     
                                                                  
   
function crossRules(resolved: Map<string, Resolved>): ConfigurationProblem[] {
  const problems: ConfigurationProblem[] = [];

  const aiMode = resolved.get('AI_MODE');
  const aiKey = resolved.get('OPENAI_API_KEY');
  if (aiMode === 'live' && (aiKey === undefined || aiKey === '')) {
    problems.push({
      variable: 'OPENAI_API_KEY',
      reason:
        'OPENAI_API_KEY is required when AI_MODE is live, because the service cannot call the provider without it.',
      remedy: 'Set OPENAI_API_KEY, or set AI_MODE to simulate.',
    });
  }

  const provider = resolved.get('PAYMENT_PROVIDER');
  const environment = resolved.get('NODE_ENV');
  if ((provider === 'mock' || provider === 'standin') && environment === 'production') {
    problems.push({
      variable: 'PAYMENT_PROVIDER',
      reason:
        'PAYMENT_PROVIDER cannot be mock or standin when NODE_ENV is production, because a production service must talk to the provider.',
      remedy: 'Set PAYMENT_PROVIDER to stripe.',
    });
  }

  if (provider === 'stripe') {
    const key = resolved.get('STRIPE_SECRET_KEY');
    if (key === undefined || key === '') {
      problems.push({
        variable: 'STRIPE_SECRET_KEY',
        reason:
          'STRIPE_SECRET_KEY is required when PAYMENT_PROVIDER is stripe, because the service cannot reach the provider without it.',
        remedy:
          'Set STRIPE_SECRET_KEY, or set PAYMENT_PROVIDER to mock for the local demonstration.',
      });
    }

    const price = resolved.get('STRIPE_PLAN_PRICE_ID_PRO');
    if (price === undefined || price === '') {
      problems.push({
        variable: 'STRIPE_PLAN_PRICE_ID_PRO',
        reason:
          'STRIPE_PLAN_PRICE_ID_PRO is required when PAYMENT_PROVIDER is stripe, because the service cannot name the price it sells.',
        remedy:
          'Set STRIPE_PLAN_PRICE_ID_PRO, or set PAYMENT_PROVIDER to mock for the local demonstration.',
      });
    }
  }

  return problems;
}

                                                             
function readValue(raw: string | undefined): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed === '' ? undefined : trimmed;
}

type Checked =
  { readonly ok: true; readonly value: Resolved } | { readonly ok: false; readonly reason: string };

function checkValue(rule: VariableRule, raw: string): Checked {
  switch (rule.kind) {
    case 'integer': {
      if (!/^\d+$/.test(raw)) {
        return { ok: false, reason: `${rule.name} is not a whole number.` };
      }
      const value = Number(raw);
      if (rule.min !== undefined && value < rule.min) {
        return { ok: false, reason: `${rule.name} is below ${rule.min}.` };
      }
      if (rule.max !== undefined && value > rule.max) {
        return { ok: false, reason: `${rule.name} is above ${rule.max}.` };
      }
      return { ok: true, value };
    }
    case 'enum': {
      if (!rule.allowed?.includes(raw)) {
        return { ok: false, reason: `${rule.name} is not a permitted value.` };
      }
      return { ok: true, value: raw };
    }
    case 'text': {
      if (rule.minLength !== undefined && raw.length < rule.minLength) {
        return { ok: false, reason: `${rule.name} is too short.` };
      }
      return { ok: true, value: raw };
    }
    case 'url': {
      const parsed = parseUrl(raw);
      if (parsed === undefined) {
        return { ok: false, reason: `${rule.name} is not an absolute http or https URL.` };
      }
      return { ok: true, value: raw };
    }
    case 'postgresUrl': {
      const parsed = parseAbsoluteUrl(raw);
      if (parsed === undefined || parsed.protocol !== 'postgresql:') {
        return { ok: false, reason: `${rule.name} is not a postgresql URL.` };
      }
      return { ok: true, value: raw };
    }
    case 'directory': {
      try {
        if (!statSync(raw).isDirectory()) {
          return { ok: false, reason: `${rule.name} is not a directory.` };
        }
        accessSync(raw, constants.R_OK);
      } catch {
        return { ok: false, reason: `${rule.name} cannot be read.` };
      }
      return { ok: true, value: raw };
    }
  }
}

function parseAbsoluteUrl(raw: string): URL | undefined {
  try {
    return new URL(raw);
  } catch {
    return undefined;
  }
}

function parseUrl(raw: string): URL | undefined {
  const parsed = parseAbsoluteUrl(raw);
  return parsed?.protocol === 'http:' || parsed?.protocol === 'https:' ? parsed : undefined;
}

   
                                                                         
  
                                                                                           
                                                                          
   
function buildConfiguration(resolved: Map<string, Resolved>): ServiceConfiguration {
  return {
    port: numberValue(resolved, 'PORT'),
    nodeEnv: textValue(resolved, 'NODE_ENV') as NodeEnvironment | undefined,
    jwtSecret: new Secret(requiredTextValue(resolved, 'JWT_SECRET')),
    logLevel: textValue(resolved, 'LOG_LEVEL') as LogLevel,
    shutdownTimeoutMs: numberValue(resolved, 'SHUTDOWN_TIMEOUT_MS'),
    sessionTtlHours: numberValue(resolved, 'SESSION_TTL_HOURS'),
    argon2MemoryKib: numberValue(resolved, 'ARGON2_MEMORY_KIB'),
    argon2Iterations: numberValue(resolved, 'ARGON2_ITERATIONS'),
    argon2Parallelism: numberValue(resolved, 'ARGON2_PARALLELISM'),
    databaseUrl: requiredSecret(resolved, 'DATABASE_URL'),
    migrationsDir: requiredTextValue(resolved, 'MIGRATIONS_DIR'),
    databasePoolMax: numberValue(resolved, 'DATABASE_POOL_MAX'),
    databaseStatementTimeoutMs: numberValue(resolved, 'DATABASE_STATEMENT_TIMEOUT_MS'),
    openaiBaseUrl: textValue(resolved, 'OPENAI_BASE_URL'),
    openaiApiKey: optionalSecret(resolved, 'OPENAI_API_KEY'),
    openaiModel: textValue(resolved, 'OPENAI_MODEL'),
    openaiReasoningEffort: textValue(resolved, 'OPENAI_REASONING_EFFORT') as
      ReasoningEffort | undefined,
    maxOutputTokens: optionalNumberValue(resolved, 'MAX_OUTPUT_TOKENS'),
    aiTransport: textValue(resolved, 'AI_TRANSPORT') as AiTransport,
    aiMode: textValue(resolved, 'AI_MODE') as AiMode,
    aiTimeoutMs: numberValue(resolved, 'AI_TIMEOUT_MS'),
    aiMaxConcurrencyPerTenant: numberValue(resolved, 'AI_MAX_CONCURRENCY_PER_TENANT'),
    aiMaxPromptChars: numberValue(resolved, 'AI_MAX_PROMPT_CHARS'),
    stripeSecretKey: new Secret(textValue(resolved, 'STRIPE_SECRET_KEY') ?? ''),
    stripeWebhookSecret: requiredSecret(resolved, 'STRIPE_WEBHOOK_SECRET'),
    stripeHost: requiredTextValue(resolved, 'STRIPE_HOST'),
    stripePort: numberValue(resolved, 'STRIPE_PORT'),
    stripeProtocol: requiredTextValue(resolved, 'STRIPE_PROTOCOL') as 'http' | 'https',
    stripePlanPriceIdPro: textValue(resolved, 'STRIPE_PLAN_PRICE_ID_PRO') ?? '',
    stripeWebhookToleranceSeconds: numberValue(resolved, 'STRIPE_WEBHOOK_TOLERANCE_SECONDS'),
    paymentProvider: textValue(resolved, 'PAYMENT_PROVIDER') as PaymentProvider,
    stripeApiBase: requiredTextValue(resolved, 'STRIPE_API_BASE'),
    stripeApiVersion: textValue(resolved, 'STRIPE_API_VERSION'),
    publicBaseUrl: requiredTextValue(resolved, 'PUBLIC_BASE_URL'),
    paymentTimeoutMs: numberValue(resolved, 'PAYMENT_TIMEOUT_MS'),
    invoiceDueDays: numberValue(resolved, 'INVOICE_DUE_DAYS'),
    invoiceCurrency: requiredTextValue(resolved, 'INVOICE_CURRENCY'),
    companyName: requiredTextValue(resolved, 'COMPANY_NAME'),
    companyAddress: addressLines(textValue(resolved, 'COMPANY_ADDRESS')),
    companyEmail: textValue(resolved, 'COMPANY_EMAIL'),
    companyTaxId: textValue(resolved, 'COMPANY_TAX_ID'),
    alertWebhookUrl: textValue(resolved, 'ALERT_WEBHOOK_URL'),
    alertWebhookSecret: textValue(resolved, 'ALERT_WEBHOOK_SECRET'),
    alertTimeoutMs: numberValue(resolved, 'ALERT_TIMEOUT_MS'),
    metricsEnabled: textValue(resolved, 'METRICS_ENABLED') === 'true',
    retentionUsageMonths: numberValue(resolved, 'RETENTION_USAGE_MONTHS'),
    retentionProviderEventDays: numberValue(resolved, 'RETENTION_PROVIDER_EVENT_DAYS'),
    retentionJobRunDays: numberValue(resolved, 'RETENTION_JOB_RUN_DAYS'),
    retentionAlertDays: numberValue(resolved, 'RETENTION_ALERT_DAYS'),
    retentionCheckoutSessionDays: numberValue(resolved, 'RETENTION_CHECKOUT_SESSION_DAYS'),
    rateLimitPerMinute: numberValue(resolved, 'RATE_LIMIT_PER_MINUTE'),
    rateLimitBurst: numberValue(resolved, 'RATE_LIMIT_BURST'),
    projectionFloorMs: numberValue(resolved, 'PROJECTION_FLOOR_MS'),
    projectionMaxFactor: numberValue(resolved, 'PROJECTION_MAX_FACTOR'),
    reservationTtlSeconds: numberValue(resolved, 'RESERVATION_TTL_SECONDS'),
  };
}

function addressLines(value: string | undefined): readonly string[] {
  if (value === undefined || value.trim() === '') {
    return [];
  }
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

function textValue(resolved: Map<string, Resolved>, name: string): string | undefined {
  const value = resolved.get(name);
  return typeof value === 'string' ? value : undefined;
}

function requiredTextValue(resolved: Map<string, Resolved>, name: string): string {
  const value = resolved.get(name);
  if (typeof value !== 'string') {
    throw new Error(`The configuration rule ${name} produced no value.`);
  }
  return value;
}

function numberValue(resolved: Map<string, Resolved>, name: string): number {
  const value = resolved.get(name);
  if (typeof value !== 'number') {
    throw new Error(`The configuration rule ${name} produced no number.`);
  }
  return value;
}

function optionalNumberValue(resolved: Map<string, Resolved>, name: string): number | undefined {
  const value = resolved.get(name);
  return typeof value === 'number' ? value : undefined;
}

function optionalSecret(resolved: Map<string, Resolved>, name: string): Secret | undefined {
  const value = resolved.get(name);
  return typeof value === 'string' ? new Secret(value) : undefined;
}

function requiredSecret(resolved: Map<string, Resolved>, name: string): Secret {
  const value = resolved.get(name);
  if (typeof value !== 'string') {
    throw new Error(`The configuration rule ${name} produced no value.`);
  }
  return new Secret(value);
}
