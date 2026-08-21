import type { ServiceConfiguration } from '../config/configuration';
import { writeLog } from '../logging/logger';
import { paymentFailure, requestRefusal } from './payment-failure';
import type { PaymentFault } from './payment-failure';
import type {
  CheckoutSession,
  CheckoutSessionRequest,
  PaymentProviderPort,
  ProviderSubscription,
} from './payment-port';

   
                                
  
                                                                                          
                                                                                        
                                               
  
                                                                                       
                                                                                          
                                                                                            
                                                     
   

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

                                                                       
function checkoutBody(request: CheckoutSessionRequest): Record<string, unknown> {
  return {
    mode: 'subscription',
    line_items: [{ price: request.priceId, quantity: 1 }],
    success_url: request.successUrl,
    cancel_url: request.cancelUrl,
                                                                                  
    metadata: { ...request.metadata, tenantId: request.tenantId, planCode: request.planCode },
  };
}

                                                                              
function incompleteRequest(
  request: CheckoutSessionRequest,
): { field: string; reason: string } | null {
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
  if (!isAbsoluteUrl(request.successUrl)) {
    return { field: 'successUrl', reason: 'The success address is not an absolute URL.' };
  }
  if (!isAbsoluteUrl(request.cancelUrl)) {
    return { field: 'cancelUrl', reason: 'The cancel address is not an absolute URL.' };
  }
  return null;
}

                                                                                
function readSession(
  payload: unknown,
): { readonly session: CheckoutSession } | { readonly fault: PaymentFault } {
  if (!isRecord(payload)) {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent an answer that is not a checkout session.',
        field: 'session',
      },
    };
  }

  const sessionId = textOf(payload['id']);
  if (sessionId === null || sessionId === '') {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent no session identifier.',
        field: 'sessionId',
      },
    };
  }

  const url = textOf(payload['url']);
  if (url === null || url === '') {
    return {
      fault: { cause: 'unusable', reason: 'The provider sent no session URL.', field: 'url' },
    };
  }
  if (!isAbsoluteUrl(url)) {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent a session URL that is not an absolute URL.',
        field: 'url',
      },
    };
  }

  const customer = textOf(payload['customer']);
  return {
    session: {
      sessionId,
      url,
      customerId: customer === null || customer === '' ? null : customer,
    },
  };
}

                                                                                    
function readSubscription(
  payload: unknown,
): { readonly subscription: ProviderSubscription } | { readonly fault: PaymentFault } {
  if (!isRecord(payload)) {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent an answer that is not a subscription.',
        field: 'subscription',
      },
    };
  }

  const subscriptionId = textOf(payload['id']);
  if (subscriptionId === null || subscriptionId === '') {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent no subscription identifier.',
        field: 'subscriptionId',
      },
    };
  }

  const customerId = textOf(payload['customer']);
  if (customerId === null || customerId === '') {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent no customer identifier.',
        field: 'customerId',
      },
    };
  }

  const status = textOf(payload['status']);
  if (status === null || status === '') {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent no subscription status.',
        field: 'status',
      },
    };
  }

  const metadata = isRecord(payload['metadata']) ? payload['metadata'] : null;
  const planCode = metadata === null ? null : textOf(metadata['plan_code']);
  if (planCode === null || planCode === '') {
    return {
      fault: { cause: 'unusable', reason: 'The provider sent no plan code.', field: 'planCode' },
    };
  }

  return {
    subscription: {
      subscriptionId,
      customerId,
      planCode,
      status,
      periodStart: instantOf(payload['current_period_start']),
      periodEnd: instantOf(payload['current_period_end']),
      cancelled: payload['canceled_at'] != null || payload['cancel_at_period_end'] === true,
    },
  };
}

                                                                                    
function readSubscriptionList(
  payload: unknown,
): { readonly subscriptions: readonly ProviderSubscription[] } | { readonly fault: PaymentFault } {
  if (!isRecord(payload)) {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent an answer that is not a list.',
        field: 'list',
      },
    };
  }

  const data = payload['data'];
  if (!Array.isArray(data)) {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent a list with no items in it.',
        field: 'data',
      },
    };
  }

  const subscriptions: ProviderSubscription[] = [];
  for (const item of data) {
    const read = readSubscription(item);
    if ('fault' in read) {
      return { fault: read.fault };
    }
    subscriptions.push(read.subscription);
  }
  return { subscriptions };
}

   
                                                                  
  
                                                                                            
                                
   
function transportFault(error: unknown): PaymentFault {
  if (isTimeout(error)) {
    return { cause: 'timeout', reason: 'The provider did not answer within the deadline.' };
  }
  return { cause: 'unreachable', reason: 'The provider could not be reached.' };
}

                                                                        
async function readJson(answer: Response): Promise<unknown> {
  try {
    const text = await answer.text();
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

                                                        
function textOf(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

                                                           
function isAbsoluteUrl(value: string): boolean {
  if (value.trim() === '') {
    return false;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

                                                                  
function instantOf(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value * 1000).toISOString();
  }
  if (typeof value === 'string' && value !== '') {
    return value;
  }
  return null;
}

                                                               
function isTimeout(error: unknown): boolean {
  return isRecord(error) && (error['name'] === 'TimeoutError' || error['name'] === 'AbortError');
}
