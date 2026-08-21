import { randomUUID } from 'node:crypto';
import type { ServiceConfiguration } from '../config/configuration';
import type { PlanCatalogue } from '../costing/plan-catalogue';
import { ServiceError } from '../errors/service-error';
import { validateCheckoutPayload } from './checkout-payload';
import type { PaymentProviderPort } from './payment-port';
import type { ProviderCustomerBinder } from './provider-customer';

   
                       
  
                                                                                              
                                                                                        
                                                                                                 
                                                                                               
  
                                                                                           
                                                                                         
  
                                                                                            
                                                            
   

export interface CheckoutAnswer {
                                                   
  readonly sessionId: string;
  readonly checkoutUrl: string;
  readonly planCode: string;
}

                                                                                 
const SUCCESS_PATH = '/billing/success';

                                                                                    
const CANCEL_PATH = '/billing/cancel';

                                                           
const PRICED_PLAN_CODE = 'pro';

export class CheckoutAction {
  constructor(
    private readonly catalogue: PlanCatalogue,
    private readonly provider: PaymentProviderPort,
    private readonly configuration: ServiceConfiguration,
    private readonly bindings: ProviderCustomerBinder,
  ) {}

     
                                                                
    
                                                                                              
                                                                    
     
  async checkout(
    tenantId: string,
    payload: unknown,
    idempotencyKey: string | undefined,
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

    const session = await this.provider.createCheckoutSession({
      tenantId,
      planCode,
      priceId,
      successUrl: `${this.configuration.publicBaseUrl}${SUCCESS_PATH}`,
      cancelUrl: `${this.configuration.publicBaseUrl}${CANCEL_PATH}`,
      idempotencyKey: idempotencyKey ?? randomUUID(),
      metadata: {},
    });

    if (session.customerId !== null) {
      await this.bindings.record(tenantId, session.customerId);
    }

    return {
      sessionId: session.sessionId,
      checkoutUrl: session.url,
      planCode,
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

   
                                                           
  
                                                                                          
                                              
   
function configuredPrice(configuration: ServiceConfiguration, planCode: string): string | null {
  if (planCode === PRICED_PLAN_CODE) {
    return configuration.stripePlanPriceIdPro;
  }
  return null;
}
