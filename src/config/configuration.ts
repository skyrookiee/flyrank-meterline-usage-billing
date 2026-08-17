export type NodeEnvironment = 'development' | 'test' | 'production';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type ReasoningEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export type AiTransport = 'responses' | 'chat' | 'auto';

export const SERVICE_CONFIGURATION = 'SERVICE_CONFIGURATION';

   
                                           
  
                                                                                          
                                                                                            
                                                                  
   
export class Secret {
  readonly #value: string;

  constructor(value: string) {
    this.#value = value;
  }

  value(): string {
    return this.#value;
  }

  toJSON(): undefined {
    return undefined;
  }
}

export interface ServiceConfiguration {
  readonly port: number;
  readonly nodeEnv: NodeEnvironment | undefined;
  readonly jwtSecret: Secret;
  readonly logLevel: LogLevel;
  readonly shutdownTimeoutMs: number;
  readonly sessionTtlHours: number;
  readonly argon2MemoryKib: number;
  readonly argon2Iterations: number;
  readonly argon2Parallelism: number;
  readonly databaseUrl: Secret;
  readonly migrationsDir: string | undefined;
  readonly databasePoolMax: number;
  readonly databaseStatementTimeoutMs: number;
  readonly openaiBaseUrl: string | undefined;
  readonly openaiApiKey: Secret | undefined;
  readonly openaiModel: string | undefined;
  readonly openaiReasoningEffort: ReasoningEffort | undefined;
  readonly maxOutputTokens: number | undefined;
  readonly aiTransport: AiTransport;
  readonly aiTimeoutMs: number;
  readonly aiMaxConcurrencyPerTenant: number;
  readonly aiMaxPromptChars: number;
  readonly stripeSecretKey: Secret | undefined;
  readonly stripeWebhookSecret: Secret | undefined;
  readonly stripeHost: string;
  readonly stripePort: number;
  readonly stripeProtocol: 'http' | 'https';
  readonly stripePlanPriceIdPro: string | undefined;
  readonly stripeWebhookToleranceSeconds: number;
  readonly webhookTargetUrl: string;
  readonly publicBaseUrl: string | undefined;
  readonly paymentTimeoutMs: number;
}

export type PublicConfiguration = Omit<
  ServiceConfiguration,
  'jwtSecret' | 'databaseUrl' | 'openaiApiKey' | 'stripeSecretKey' | 'stripeWebhookSecret'
>;

   
                                               
  
                                                                                             
                                                                                          
   
export function publicConfiguration(config: ServiceConfiguration): PublicConfiguration {
  const { jwtSecret, databaseUrl, openaiApiKey, stripeSecretKey, stripeWebhookSecret, ...rest } =
    config;
  return rest;
}
