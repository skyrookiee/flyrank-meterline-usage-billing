   
                                                
  
                                                                                       
                                                                                  
                                                                                       
            
  
                                                                                       
                                                                                   
   

import type { PaymentFault } from './payment-failure';
import { paymentFailure, requestRefusal } from './payment-failure';
import type {
  CheckoutSession,
  CheckoutSessionRequest,
  PaymentProviderPort,
  PortalRequest,
  PortalSession,
  ProviderSubscription,
} from './payment-port';
import type { StripeClient } from './stripe-client';
import {
  hasMoreOf,
  lastIdentifierOf,
  readPortalSession,
  readStripeSession,
  readStripeSubscription,
  readStripeSubscriptionList,
} from './stripe-readers';

const PAGE_SIZE = 100;

const CHECKOUT_PATH = '/v1/checkout/sessions';

const PORTAL_PATH = '/v1/billing_portal/sessions';

                                                           
const SUBSCRIPTIONS_PATH = '/v1/subscriptions';

export class StripeAdapter implements PaymentProviderPort {
  constructor(private readonly client: StripeClient) {}

     
                                                
    
                                                                                        
                                                                                       
                                                                                  
                                                                          
     
  async createCheckoutSession(request: CheckoutSessionRequest): Promise<CheckoutSession> {
    const refusal = incomplete(request);
    if (refusal !== null) {
      throw requestRefusal(refusal.field, refusal.reason);
    }

    const exchange = await this.client.post(
      CHECKOUT_PATH,
      {
        mode: 'subscription',
        line_items: [{ price: request.priceId, quantity: 1 }],
        success_url: request.successUrl,
        cancel_url: request.cancelUrl,
        client_reference_id: request.tenantId,
        metadata: { ...request.metadata, tenantId: request.tenantId, planCode: request.planCode },
        subscription_data: {
          metadata: { tenantId: request.tenantId, planCode: request.planCode },
        },
      },
      request.idempotencyKey,
    );

    if (!exchange.ok) {
      throw paymentFailure(exchange.fault);
    }

    const read = readStripeSession(exchange.payload);
    if ('fault' in read) {
      throw paymentFailure(read.fault);
    }

    return read.session;
  }

     
                            
    
                                                                                       
                                            
     
  async readSubscription(subscriptionId: string): Promise<ProviderSubscription | null> {
    if (subscriptionId.trim() === '') {
      throw requestRefusal('subscriptionId', 'The subscription identifier is missing.');
    }

    const exchange = await this.client.get(
      `${SUBSCRIPTIONS_PATH}/${encodeURIComponent(subscriptionId)}`,
    );
    if (!exchange.ok) {
      throw paymentFailure(exchange.fault);
    }
    if (exchange.status === 404) {
      return null;
    }

    const read = readStripeSubscription(exchange.payload);
    if ('fault' in read) {
      throw paymentFailure(read.fault);
    }
    return read.subscription;
  }

     
                                                   
    
                                                                                        
                                                       
     
  async listSubscriptions(): Promise<readonly ProviderSubscription[]> {
    const subscriptions: ProviderSubscription[] = [];
    let after: string | undefined;

    for (;;) {
      const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (after !== undefined) {
        query.set('starting_after', after);
      }

      const exchange = await this.client.get(`${SUBSCRIPTIONS_PATH}?${query.toString()}`);
      if (!exchange.ok) {
        throw paymentFailure(exchange.fault);
      }

      const read = readStripeSubscriptionList(exchange.payload);
      if ('fault' in read) {
        throw paymentFailure(read.fault);
      }
      subscriptions.push(...read.subscriptions);

      if (!hasMoreOf(exchange.payload)) {
        return subscriptions;
      }

      const next = lastIdentifierOf(exchange.payload);
      if (next === null || next === after) {
        return subscriptions;
      }
      after = next;
    }
  }

  async createPortalSession(request: PortalRequest): Promise<PortalSession> {
    if (request.customerId.trim() === '') {
      throw requestRefusal('customerId', 'The customer identifier is missing.');
    }

    const exchange = await this.client.post(PORTAL_PATH, {
      customer: request.customerId,
      return_url: request.returnUrl,
    });
    if (!exchange.ok) {
      throw paymentFailure(exchange.fault);
    }

    const read = readPortalSession(exchange.payload);
    if ('fault' in read) {
      throw paymentFailure(read.fault);
    }

    return { sessionId: read.url, url: read.url };
  }

     
                                                              
    
                                                                                        
                                                    
     
  async cancelSubscriptionAtPeriodEnd(subscriptionId: string): Promise<ProviderSubscription> {
    if (subscriptionId.trim() === '') {
      throw requestRefusal('subscriptionId', 'The subscription identifier is missing.');
    }

    const exchange = await this.client.post(
      `${SUBSCRIPTIONS_PATH}/${encodeURIComponent(subscriptionId)}`,
      { cancel_at_period_end: 'true' },
    );
    if (!exchange.ok) {
      throw paymentFailure(exchange.fault);
    }

    const read = readStripeSubscription(exchange.payload);
    if ('fault' in read) {
      throw paymentFailure(read.fault);
    }
    return read.subscription;
  }
}

                                                                              
function incomplete(request: CheckoutSessionRequest): { field: string; reason: string } | null {
  if (request.priceId.trim() === '') {
    return { field: 'priceId', reason: 'The price identifier is missing.' };
  }
  if (request.tenantId.trim() === '') {
    return { field: 'tenantId', reason: 'The tenant identifier is missing.' };
  }
  if (request.planCode.trim() === '') {
    return { field: 'planCode', reason: 'The plan code is missing.' };
  }
  if (request.idempotencyKey.trim() === '') {
    return { field: 'idempotencyKey', reason: 'The idempotency key is missing.' };
  }
  return null;
}

                                                                                        
export function requestFault(field: string, reason: string): PaymentFault {
  return { cause: 'rejected', reason: `${field}: ${reason}` };
}
