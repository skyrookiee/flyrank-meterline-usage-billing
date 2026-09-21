import { createHash } from 'node:crypto';
import type {
  CheckoutSession,
  CheckoutSessionRequest,
  PaymentProviderPort,
  PortalRequest,
  PortalSession,
  ProviderSubscription,
} from './payment-port';

   
                                   
  
                                                                                         
                                                                                      
                                                                                      
                                                                  
  
                                                                                       
                                                                                    
                                                                                
  
                                                                                      
   
export class InProcessPaymentAdapter implements PaymentProviderPort {
  readonly #subscriptions = new Map<string, ProviderSubscription>();

  createCheckoutSession(request: CheckoutSessionRequest): Promise<CheckoutSession> {
    const key = digest(`${request.tenantId}:${request.planCode}:${request.idempotencyKey}`);
    const sessionId = `cs_meterline_${key.slice(0, 24)}`;

    return Promise.resolve({
      sessionId,
      url: `https://checkout.meterline.local/session/${sessionId}`,
      customerId: `cus_meterline_${digest(request.tenantId).slice(0, 16)}`,
    });
  }

  readSubscription(subscriptionId: string): Promise<ProviderSubscription | null> {
    const known = this.#subscriptions.get(subscriptionId);
    if (known !== undefined) {
      return Promise.resolve(known);
    }

    return Promise.resolve(this.#remember(subscriptionId));
  }

  listSubscriptions(): Promise<readonly ProviderSubscription[]> {
    return Promise.resolve([...this.#subscriptions.values()]);
  }

  createPortalSession(request: PortalRequest): Promise<PortalSession> {
    const key = digest(`${request.tenantId}:${request.customerId}`);
    const sessionId = `bps_meterline_${key.slice(0, 20)}`;

    return Promise.resolve({
      sessionId,
      url: `https://billing.meterline.local/portal/${sessionId}`,
    });
  }

  async cancelSubscriptionAtPeriodEnd(subscriptionId: string): Promise<ProviderSubscription> {
    const existing =
      (await this.readSubscription(subscriptionId)) ?? this.#remember(subscriptionId);
    const cancelled: ProviderSubscription = {
      ...existing,
      cancelled: true,
    };
    this.#subscriptions.set(subscriptionId, cancelled);
    return cancelled;
  }

     
                                                                                 
    
                                                                                    
                                                                                 
                                                                                      
                                                                                      
                                       
     
  #remember(subscriptionId: string): ProviderSubscription {
    const subscription: ProviderSubscription = {
      subscriptionId,
      customerId: 'cus_meterline_local',
      planCode: 'pro',
      status: 'active',
      periodStart: null,
      periodEnd: null,
      cancelled: false,
    };
    this.#subscriptions.set(subscriptionId, subscription);
    return subscription;
  }
}

function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
