import { createHash } from 'node:crypto';
import type { ServiceConfiguration } from '../config/configuration';
import type { PlanCatalogue } from '../costing/plan-catalogue';
import { PAID_PLAN_CODE } from '../costing/plan-catalogue';
import { ServiceError } from '../errors/service-error';
import { validateCheckoutPayload } from './checkout-payload';
import type { CheckoutStore } from './checkout-store';
import type { PaymentProviderPort } from './payment-port';
import type { ProviderCustomerBinder } from './provider-customer';

   
                       
  
                                                                                              
                                                                                        
                                                                                                 
                                                                                               
  
                                                                                           
                                                                                             
  
                                                                                            
                                                            
  
                                                                                        
                                                                   
   

export interface CheckoutAnswer {
                                                   
  readonly sessionId: string;
  readonly checkoutUrl: string;
  readonly planCode: string;
  readonly replayed: boolean;
}

                                                                                 
const SUCCESS_PATH = '/billing/success';

                                                                                    
const CANCEL_PATH = '/billing/cancel';

const SESSION_LIFETIME_MS = 24 * 60 * 60 * 1000;

export class CheckoutAction {
  constructor(
    private readonly catalogue: PlanCatalogue,
    private readonly provider: PaymentProviderPort,
    private readonly configuration: ServiceConfiguration,
    private readonly bindings: ProviderCustomerBinder,
    private readonly sessions: CheckoutStore,
  ) {}

     
                                                                
    
                                                                                              
                                                                    
    
                                                                                          
                                                                                      
                                                                                           
           
     
  async checkout(
    tenantId: string,
    payload: unknown,
    idempotencyKey: string | undefined,
    fingerprint?: string,
  ): Promise<CheckoutAnswer> {
    const validation = validateCheckoutPayload(payload);
    if (!validation.ok) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: validation.problems,
      });
    }

    const planCode = validation.value.planCode;
    const priceId = await this.priceFor(planCode);
    if (priceId === null) {
      throw new ServiceError('INVALID_PLAN', 'The plan cannot be bought.');
    }

    if (idempotencyKey === undefined || idempotencyKey.trim() === '') {
      throw new ServiceError('MISSING_IDEMPOTENCY_KEY', 'The idempotency key is required.');
    }

    const requestHash = digestOf(planCode, fingerprint);

    const existing = await this.sessions.find(tenantId, idempotencyKey);
    if (existing !== undefined) {
      if (existing.requestHash !== requestHash) {
        throw new ServiceError(
          'IDEMPOTENCY_KEY_CONFLICT',
          'The idempotency key was used for a different request.',
        );
      }
      if (existing.expiresAt.getTime() > Date.now()) {
        return {
          sessionId: existing.providerSessionId,
          checkoutUrl: existing.checkoutUrl,
          planCode,
          replayed: true,
        };
      }
    }

    const session = await this.provider.createCheckoutSession({
      tenantId,
      planCode,
      priceId,
      successUrl: `${this.configuration.publicBaseUrl}${SUCCESS_PATH}`,
      cancelUrl: `${this.configuration.publicBaseUrl}${CANCEL_PATH}`,
      idempotencyKey,
      metadata: {},
    });

    if (session.customerId !== null) {
      await this.bindings.record(tenantId, session.customerId);
    }

    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
    const written = await this.sessions.write(
      tenantId,
      idempotencyKey,
      requestHash,
      session.sessionId,
      session.url,
      expiresAt,
    );

    return {
      sessionId: written?.providerSessionId ?? session.sessionId,
      checkoutUrl: written?.checkoutUrl ?? session.url,
      planCode,
      replayed: false,
    };
  }

     
                                                                                              
          
    
                                                                                                
                                                                                              
     
  private async priceFor(planCode: string): Promise<string | null> {
    const plans = await this.catalogue.all();
    const plan = plans.find((candidate) => candidate.code === planCode);
    if (plan === undefined || !plan.isActive) {
      return null;
    }
    return configuredPrice(this.configuration, planCode);
  }
}

   
                                            
  
                                                                                          
                                                            
   
function digestOf(planCode: string, fingerprint: string | undefined): string {
  return createHash('sha256')
    .update(`${planCode}:${fingerprint ?? ''}`)
    .digest('hex');
}

   
                                                           
  
                                                                                          
                                              
   
function configuredPrice(configuration: ServiceConfiguration, planCode: string): string | null {
  if (planCode === PAID_PLAN_CODE) {
    return configuration.stripePlanPriceIdPro;
  }
  return null;
}
