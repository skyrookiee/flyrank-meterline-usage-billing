   
                                    
  
                                                                                     
                                                                                
                                                                                         
                                                                                  
                                               
   

import type { PaymentFault } from './payment-failure';
import type { CheckoutSession, ProviderSubscription } from './payment-port';

                                                     
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

                                                      
function textOf(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

                                                                       
function instantOf(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value * 1000).toISOString();
  }
  if (typeof value === 'string' && value !== '') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
  }
  return null;
}

                                                                 
function metadataOf(object: Record<string, unknown>): Record<string, unknown> | null {
  const metadata = object['metadata'];
  return isRecord(metadata) ? metadata : null;
}

                                                         
function firstItemOf(object: Record<string, unknown>): Record<string, unknown> | null {
  const items = object['items'];
  if (!isRecord(items)) {
    return null;
  }
  const data = items['data'];
  if (!Array.isArray(data)) {
    return null;
  }
  const first: unknown = data[0];
  return isRecord(first) ? first : null;
}

   
                               
  
                                                                                   
                                                                                      
                           
   
function periodOf(object: Record<string, unknown>): { start: string | null; end: string | null } {
  const item = firstItemOf(object);

  const start =
    instantOf(object['current_period_start']) ??
    (item === null ? null : instantOf(item['current_period_start']));
  const end =
    instantOf(object['current_period_end']) ??
    (item === null ? null : instantOf(item['current_period_end']));

  return { start, end };
}

                                                                                
export function readStripeSession(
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
  if (sessionId === null) {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent no session identifier.',
        field: 'sessionId',
      },
    };
  }

  const url = textOf(payload['url']);
  if (url === null) {
    return {
      fault: { cause: 'unusable', reason: 'The provider sent no session URL.', field: 'url' },
    };
  }

  const customer = textOf(payload['customer']);
  return {
    session: {
      sessionId,
      url,
      customerId: customer,
    },
  };
}

                                                                                            
export function readStripeSubscription(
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
  if (subscriptionId === null) {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent no subscription identifier.',
        field: 'subscriptionId',
      },
    };
  }

  const customerId = textOf(payload['customer']);
  if (customerId === null) {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent no customer identifier.',
        field: 'customerId',
      },
    };
  }

  const status = textOf(payload['status']);
  if (status === null) {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent no subscription status.',
        field: 'status',
      },
    };
  }

  const metadata = metadataOf(payload);
  const planCode =
    metadata === null ? null : (textOf(metadata['plan_code']) ?? textOf(metadata['planCode']));
  if (planCode === null) {
    return {
      fault: { cause: 'unusable', reason: 'The provider sent no plan code.', field: 'planCode' },
    };
  }

  const period = periodOf(payload);
  const cancelled = payload['canceled_at'] != null || payload['cancel_at_period_end'] === true;

  return {
    subscription: {
      subscriptionId,
      customerId,
      planCode,
      status,
      periodStart: period.start,
      periodEnd: period.end,
      cancelled,
    },
  };
}

                                                                                    
export function readStripeSubscriptionList(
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
    const read = readStripeSubscription(item);
    if ('fault' in read) {
      return { fault: read.fault };
    }
    subscriptions.push(read.subscription);
  }

  return { subscriptions };
}

   
                                                       
  
                                                                                     
                                                                      
   
export function hasMoreOf(payload: unknown): boolean {
  if (!isRecord(payload)) {
    return false;
  }
  return payload['has_more'] === true;
}

                                                                              
export function lastIdentifierOf(payload: unknown): string | null {
  if (!isRecord(payload)) {
    return null;
  }
  const data = payload['data'];
  if (!Array.isArray(data)) {
    return null;
  }
  const last: unknown = data[data.length - 1];
  if (!isRecord(last)) {
    return null;
  }
  return textOf(last['id']);
}

                                                                                       
export function readPortalSession(
  payload: unknown,
): { readonly url: string } | { readonly fault: PaymentFault } {
  if (!isRecord(payload)) {
    return {
      fault: {
        cause: 'unusable',
        reason: 'The provider sent an answer that is not a portal session.',
        field: 'session',
      },
    };
  }

  const url = textOf(payload['url']);
  if (url === null) {
    return {
      fault: { cause: 'unusable', reason: 'The provider sent no portal URL.', field: 'url' },
    };
  }

  return { url };
}
