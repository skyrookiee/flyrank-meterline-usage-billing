   
                                                                      
  
                                                                                     
                                                                                       
                                                               
   

import type { PaymentFault } from './payment-failure';
import type { CheckoutSession } from './payment-port';
import type { CheckoutSessionRequest } from './payment-port';
import type { ProviderSubscription } from './payment-port';

                                                                       
export function checkoutBody(request: CheckoutSessionRequest): Record<string, unknown> {
  return {
    mode: 'subscription',
    line_items: [{ price: request.priceId, quantity: 1 }],
    success_url: request.successUrl,
    cancel_url: request.cancelUrl,
                                                                                  
    metadata: { ...request.metadata, tenantId: request.tenantId, planCode: request.planCode },
  };
}

                                                                              
export function incompleteRequest(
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

                                                                                
export function readSession(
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

                                                                                    
export function readSubscription(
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

                                                                                    
export function readSubscriptionList(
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

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

                                                        
export function textOf(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

                                                           
export function isAbsoluteUrl(value: string): boolean {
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

                                                                  
export function instantOf(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value * 1000).toISOString();
  }
  if (typeof value === 'string' && value !== '') {
    return value;
  }
  return null;
}
