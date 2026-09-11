import { ServiceError } from '../errors/service-error';
import type { ReadLayer } from '../database/read-layer';
import { findSubscription } from '../quota/subscription';
import type { PaymentProviderPort } from './payment-port';

   
                                           
  
                                                                                    
                                                                                    
                                                                                      
                                      
  
                                                                                        
                                                                                        
                                          
   

export interface PortalAnswer {
  readonly url: string;
}

export interface CancellationAnswer {
  readonly cancelAtPeriodEnd: boolean;
  readonly currentPeriodEnd: string;
}

export class BillingAction {
  constructor(
    private readonly provider: PaymentProviderPort,
    private readonly reads: ReadLayer,
    private readonly portalReturnUrl: string,
  ) {}

     
                                                      
    
                                                                                       
                                                             
     
  async portal(tenantId: string): Promise<PortalAnswer> {
    const customerId = await this.customerIdOf(tenantId);
    const session = await this.provider.createPortalSession({
      tenantId,
      customerId,
      returnUrl: this.portalReturnUrl,
    });

    return { url: session.url };
  }

     
                                           
    
                                                                                   
                                                                             
                                        
     
  async cancel(tenantId: string): Promise<CancellationAnswer> {
    const subscription = await findSubscription(this.reads, tenantId);
    if (subscription === undefined) {
      throw new ServiceError('NOT_FOUND', 'The subscription was not found.');
    }

    const identifier = await this.subscriptionIdOf(tenantId);
    if (identifier === null) {
      throw new ServiceError(
        'VALIDATION_ERROR',
        'The subscription cannot be ended because the provider has not issued an identifier for it.',
      );
    }

    const changed = await this.provider.cancelSubscriptionAtPeriodEnd(identifier);

    return {
      cancelAtPeriodEnd: changed.cancelled,
      currentPeriodEnd: changed.periodEnd ?? subscription.periodEnd.toISOString(),
    };
  }

                                                             
  private async customerIdOf(tenantId: string): Promise<string> {
    const identifier = await this.subscriptionIdOf(tenantId);
    if (identifier === null) {
      throw new ServiceError(
        'VALIDATION_ERROR',
        'The subscription has no provider identifier, because it was never bought.',
      );
    }

    const subscription = await this.provider.readSubscription(identifier);
    if (subscription === null) {
      throw new ServiceError('NOT_FOUND', 'The subscription was not found.');
    }
    return subscription.customerId;
  }

                                                                 
  private async subscriptionIdOf(tenantId: string): Promise<string | null> {
    const rows = await this.reads.listScoped(
      tenantId,
      'subscriptions',
      [{ name: 'provider_subscription_id', kind: 'optional_text' }],
      {},
      (values) => values.provider_subscription_id,
    );

    return rows[0] ?? null;
  }
}
