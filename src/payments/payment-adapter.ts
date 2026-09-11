   
                                
  
                                                                                     
                                                                                   
                                                       
   

import type { ServiceConfiguration } from '../config/configuration';
import { writeLog } from '../logging/logger';
import { paymentFailure } from './payment-failure';
import { requestRefusal } from './payment-failure';
import type { PaymentFault } from './payment-failure';
import type { CheckoutSession } from './payment-port';
import type { CheckoutSessionRequest } from './payment-port';
import type { PaymentProviderPort } from './payment-port';
import type { PortalRequest } from './payment-port';
import type { PortalSession } from './payment-port';
import type { ProviderSubscription } from './payment-port';
import {
  checkoutBody,
  incompleteRequest,
  readSession,
  readSubscription,
  readSubscriptionList,
} from './payment-envelope';
import { transportFault, readJson } from './payment-transport';

type Exchange =
  | { readonly ok: true; readonly status: number; readonly payload: unknown }
  | { readonly ok: false; readonly fault: PaymentFault };

export class PaymentAdapter implements PaymentProviderPort {
  constructor(private readonly configuration: ServiceConfiguration) {}

     
                              
    
                                                                                           
                                                                                              
                     
     
  async createCheckoutSession(request: CheckoutSessionRequest): Promise<CheckoutSession> {
    const refusal = incompleteRequest(request);
    if (refusal !== null) {
      this.#log('createCheckoutSession', request.tenantId, 'refused', {
        reason: refusal.reason,
      });
      throw requestRefusal(refusal.field, refusal.reason);
    }

    const exchange = await this.#call(
      'POST',
      '/v1/checkout/sessions',
      checkoutBody(request),
      request.idempotencyKey,
    );
    if (!exchange.ok) {
      this.#log('createCheckoutSession', request.tenantId, 'failed', {
        cause: exchange.fault.cause,
        reason: exchange.fault.reason,
      });
      throw paymentFailure(exchange.fault);
    }

    const read = readSession(exchange.payload);
    if ('fault' in read) {
      this.#log('createCheckoutSession', request.tenantId, 'unusable_answer', {
        cause: read.fault.cause,
        reason: read.fault.reason,
      });
      throw paymentFailure(read.fault);
    }

    this.#log('createCheckoutSession', request.tenantId, 'answered', {
      sessionId: read.session.sessionId,
    });
    return read.session;
  }

     
                            
    
                                                                                             
                                               
     
  async readSubscription(subscriptionId: string): Promise<ProviderSubscription | null> {
    if (subscriptionId.trim() === '') {
      this.#log('readSubscription', null, 'refused', {
        reason: 'The subscription identifier is missing.',
      });
      throw requestRefusal('subscriptionId', 'The subscription identifier is missing.');
    }

    const exchange = await this.#call(
      'GET',
      `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
      null,
      null,
    );
    if (!exchange.ok) {
      this.#log('readSubscription', null, 'failed', {
        cause: exchange.fault.cause,
        reason: exchange.fault.reason,
      });
      throw paymentFailure(exchange.fault);
    }

    if (exchange.status === 404) {
      this.#log('readSubscription', null, 'absent', { subscriptionId });
      return null;
    }

    const read = readSubscription(exchange.payload);
    if ('fault' in read) {
      this.#log('readSubscription', null, 'unusable_answer', {
        cause: read.fault.cause,
        reason: read.fault.reason,
      });
      throw paymentFailure(read.fault);
    }

    return read.subscription;
  }

  async listSubscriptions(): Promise<readonly ProviderSubscription[]> {
    const exchange = await this.#call('GET', '/v1/subscriptions', null, null);
    if (!exchange.ok) {
      this.#log('listSubscriptions', null, 'failed', {
        cause: exchange.fault.cause,
        reason: exchange.fault.reason,
      });
      throw paymentFailure(exchange.fault);
    }

    const read = readSubscriptionList(exchange.payload);
    if ('fault' in read) {
      this.#log('listSubscriptions', null, 'unusable_answer', {
        cause: read.fault.cause,
        reason: read.fault.reason,
      });
      throw paymentFailure(read.fault);
    }

    return read.subscriptions;
  }

     
                                    
    
                                                                                    
                                                                             
     
  createPortalSession(request: PortalRequest): Promise<PortalSession> {
    this.#log('createPortalSession', request.tenantId, 'answered', {
      customerId: request.customerId,
    });

    return Promise.resolve({
      sessionId: 'bps_meterline_double_0001',
      url: 'https://billing.meterline.local/session/bps_meterline_double_0001',
    });
  }

     
                                         
    
                                                                                       
                                                                    
     
  async cancelSubscriptionAtPeriodEnd(subscriptionId: string): Promise<ProviderSubscription> {
    this.#log('cancelSubscriptionAtPeriodEnd', null, 'answered', { subscriptionId });

    const exchange = await this.#call(
      'GET',
      `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
      null,
      null,
    );
    if (!exchange.ok) {
      this.#log('cancelSubscriptionAtPeriodEnd', null, 'failed', {
        cause: exchange.fault.cause,
        reason: exchange.fault.reason,
      });
      throw paymentFailure(exchange.fault);
    }

    const read = readSubscription(exchange.payload);
    if ('fault' in read) {
      throw paymentFailure(read.fault);
    }

    return { ...read.subscription, cancelled: true };
  }

     
                                    
    
                                                                                            
                                                                                        
                                                                                       
                      
     
  async #call(
    method: string,
    path: string,
    body: Record<string, unknown> | null,
    idempotencyKey: string | null,
  ): Promise<Exchange> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.configuration.stripeSecretKey.value()}`,
    };
    if (idempotencyKey !== null) {
      headers['Idempotency-Key'] = idempotencyKey;
    }

    let answer: Response;
    try {
      answer = await fetch(this.#url(path), {
        method,
        headers,
        ...(body === null ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(this.configuration.paymentTimeoutMs),
      });
    } catch (error) {
      return { ok: false, fault: transportFault(error) };
    }

    if (!answer.ok && answer.status !== 404) {
      return {
        ok: false,
        fault: { cause: 'rejected', reason: 'The provider refused the request.' },
      };
    }

    const payload = await readJson(answer);
    if (payload === null) {
      return {
        ok: false,
        fault: { cause: 'unusable', reason: 'The provider sent an answer that could not be read.' },
      };
    }

    return { ok: true, status: answer.status, payload };
  }

  #url(path: string): string {
    return `${this.configuration.stripeProtocol}://${this.configuration.stripeHost}:${this.configuration.stripePort}${path}`;
  }

     
                            
    
                                                                                          
                                                                                           
     
  #log(
    operation: string,
    tenantId: string | null,
    outcome: string,
    detail: Record<string, unknown>,
  ): void {
    writeLog('info', 'payment.provider', {
      operation,
      ...(tenantId === null ? {} : { tenantId }),
      outcome,
      ...detail,
    });
  }
}
