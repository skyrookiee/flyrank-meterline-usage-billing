import { accessSync, constants, statSync } from 'node:fs';
import type {
  AiTransport,
  LogLevel,
  NodeEnvironment,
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

  if (problems.length > 0) {
    return { ok: false, problems };
  }

  return { ok: true, config: buildConfiguration(resolved) };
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
    aiTimeoutMs: numberValue(resolved, 'AI_TIMEOUT_MS'),
    aiMaxConcurrencyPerTenant: numberValue(resolved, 'AI_MAX_CONCURRENCY_PER_TENANT'),
    aiMaxPromptChars: numberValue(resolved, 'AI_MAX_PROMPT_CHARS'),
    stripeSecretKey: requiredSecret(resolved, 'STRIPE_SECRET_KEY'),
    stripeWebhookSecret: optionalSecret(resolved, 'STRIPE_WEBHOOK_SECRET'),
    stripeHost: requiredTextValue(resolved, 'STRIPE_HOST'),
    stripePort: numberValue(resolved, 'STRIPE_PORT'),
    stripeProtocol: requiredTextValue(resolved, 'STRIPE_PROTOCOL') as 'http' | 'https',
    stripePlanPriceIdPro: requiredTextValue(resolved, 'STRIPE_PLAN_PRICE_ID_PRO'),
    stripeWebhookToleranceSeconds: numberValue(resolved, 'STRIPE_WEBHOOK_TOLERANCE_SECONDS'),
    webhookTargetUrl: requiredTextValue(resolved, 'WEBHOOK_TARGET_URL'),
    publicBaseUrl: requiredTextValue(resolved, 'PUBLIC_BASE_URL'),
    paymentTimeoutMs: numberValue(resolved, 'PAYMENT_TIMEOUT_MS'),
  };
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
