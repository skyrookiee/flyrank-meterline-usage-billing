export type NodeEnvironment = 'development' | 'test' | 'production';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type ReasoningEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export type AiTransport = 'responses' | 'chat' | 'auto';

   
                                               
  
                                                                                       
                                                                                       
                                                                                        
   
export type PaymentProvider = 'stripe' | 'mock' | 'standin';

   
                                          
  
                                                                        
                              
   
export type AiMode = 'simulate' | 'live';

export const SERVICE_CONFIGURATION = 'SERVICE_CONFIGURATION';

   
                                                                    
  
                                                                                             
                                                                                       
                                                                                      
             
   
export const JOB_MAX_ATTEMPTS = 3;

                                                                                       
export const JOB_BACKOFF_BASE_MS = 1_000;

                                                                                          
export const JOB_BACKOFF_CEILING_MS = 30_000;

   
                                           
  
                                                                                          
                                                                                            
                                                                  
   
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
  readonly migrationsDir: string;
  readonly databasePoolMax: number;
  readonly databaseStatementTimeoutMs: number;
  readonly openaiBaseUrl: string | undefined;
  readonly openaiApiKey: Secret | undefined;
  readonly openaiModel: string | undefined;
  readonly openaiReasoningEffort: ReasoningEffort | undefined;
  readonly maxOutputTokens: number | undefined;
  readonly aiTransport: AiTransport;
  readonly aiMode: AiMode;
  readonly aiTimeoutMs: number;
  readonly aiMaxConcurrencyPerTenant: number;
  readonly aiMaxPromptChars: number;
  readonly stripeSecretKey: Secret;
  readonly stripeWebhookSecret: Secret;
  readonly stripeHost: string;
  readonly stripePort: number;
  readonly stripeProtocol: 'http' | 'https';
  readonly stripePlanPriceIdPro: string;
  readonly stripeWebhookToleranceSeconds: number;
  readonly paymentProvider: PaymentProvider;
  readonly stripeApiBase: string;
  readonly stripeApiVersion: string | undefined;
  readonly publicBaseUrl: string;
  readonly paymentTimeoutMs: number;
                                            
  readonly invoiceDueDays: number;
  readonly invoiceCurrency: string;
                                                        
  readonly companyName: string;
                                                                               
  readonly companyAddress: readonly string[];
  readonly companyEmail: string | undefined;
                                     
  readonly companyTaxId: string | undefined;
                                                                               
  readonly alertWebhookUrl: string | undefined;
  readonly alertWebhookSecret: string | undefined;
                                                         
  readonly alertTimeoutMs: number;
  readonly metricsEnabled: boolean;
                                                   
  readonly retentionUsageMonths: number;
                                                      
  readonly retentionProviderEventDays: number;
                                             
  readonly retentionJobRunDays: number;
                                           
  readonly retentionAlertDays: number;
                                                      
  readonly retentionCheckoutSessionDays: number;
                                                         
  readonly rateLimitPerMinute: number;
  readonly rateLimitBurst: number;
                                                                                     
  readonly projectionFloorMs: number;
                                                                       
  readonly projectionMaxFactor: number;
                                                                     
  readonly reservationTtlSeconds: number;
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
