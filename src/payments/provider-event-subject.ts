   
                                                                                  
  
                                                                                         
                                                                                      
                                              
   

import type { ProviderEvent } from './provider-event-receipt';
import type { SubscriptionRow } from './provider-event-row';
import { firstItemOf, isRecord, metadataOf, periodOfObject } from './provider-event-object';

                                             
export const CHECKOUT_COMPLETED = 'checkout.session.completed';

   
                                                
  
                                                                                     
                         
   
export const SUBSCRIPTION_UPDATED = 'customer.subscription.updated';

                                                    
export const SUBSCRIPTION_DELETED = 'customer.subscription.deleted';

   
                                                             
  
                                                                                    
                                                                                 
                                                                       
   
export const LEGACY_SUBSCRIPTION_UPDATED = 'subscription.updated';
export const LEGACY_SUBSCRIPTION_DELETED = 'subscription.deleted';

                                                       
export const STATUSES = ['active', 'past_due', 'canceled'] as const;

                                                                                      
export interface Subject {
                                                                           
  readonly providerSubscriptionId: string | null;
                                                    
  readonly providerCustomerId: string | null;
  readonly planCode: string | null;
  readonly priceId: string | null;
                                                              
  readonly status: string | null;
  readonly periodStart: Date | null;
  readonly periodEnd: Date | null;
  readonly cancelAtPeriodEnd: boolean | null;
                                                                                             
  readonly sessionTenantId: string | null;
}

export type Period =
  | { readonly kind: 'none' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'bounds'; readonly start: Date; readonly end: Date };

                                                                          
export type CustomerMatch =
  | { readonly kind: 'none' }
  | { readonly kind: 'one'; readonly row: SubscriptionRow }
  | { readonly kind: 'ambiguous' };

   
                                                                                  
  
                                                                                                 
                                                                                         
                                   
   
export function readSubject(event: ProviderEvent): Subject {
  const data = recordOf(event.payload['data']);
  const object = data === null ? null : recordOf(data['object']);
  if (object === null) {
    return emptySubject();
  }

  const metadata = metadataOf(object);
  const period = periodOfObject(object);

  return {
    providerSubscriptionId: isCheckout(event.type)
      ? textOf(object['subscription'])
      : textOf(object['id']),
    providerCustomerId: textOf(object['customer']),
    planCode:
      metadata === null ? null : (textOf(metadata['plan_code']) ?? textOf(metadata['planCode'])),
    priceId: priceOf(object),
    status: statusOf(object),
    periodStart: period.start,
    periodEnd: period.end,
    cancelAtPeriodEnd:
      object['cancel_at_period_end'] === true
        ? true
        : object['cancel_at_period_end'] === false
          ? false
          : null,
    sessionTenantId: sessionTenantOf(object, metadata),
  };
}

                                                                     
function isCheckout(type: string): boolean {
  return type === CHECKOUT_COMPLETED;
}

                                    
export function emptySubject(): Subject {
  return {
    providerSubscriptionId: null,
    providerCustomerId: null,
    planCode: null,
    priceId: null,
    status: null,
    periodStart: null,
    periodEnd: null,
    cancelAtPeriodEnd: null,
    sessionTenantId: null,
  };
}

   
                                                                 
  
                                                                                    
                                                                                      
                                                                                       
                                                                          
   
export function sessionTenantOf(
  object: Record<string, unknown>,
  metadata: Record<string, unknown> | null,
): string | null {
  if (metadata !== null) {
    const tenantId = textOf(metadata['tenantId']);
    if (tenantId !== null && textOf(metadata['planCode']) !== null) {
      return tenantId;
    }
  }

                                                                                        
                                                                                        
                              
  const reference = textOf(object['client_reference_id']);
  if (reference !== null && metadata !== null && textOf(metadata['planCode']) !== null) {
    return reference;
  }

  return null;
}

   
                                      
  
                                                                                      
                                                                   
   
export function priceOf(object: Record<string, unknown>): string | null {
  const item = firstItemOf(object);
  if (item !== null) {
    const price = item['price'];
    if (isRecord(price)) {
      const identifier = textOf(price['id']);
      if (identifier !== null) {
        return identifier;
      }
    }
  }

  const items: unknown = object['line_items'];
  if (!Array.isArray(items)) {
    return null;
  }
  const first: unknown = items[0];
  if (!isRecord(first)) {
    return null;
  }
  return textOf(first['price']);
}

                                                                            
export function statusOf(object: Record<string, unknown>): string | null {
  const status = textOf(object['status']);
  return status !== null && (STATUSES as readonly string[]).includes(status) ? status : null;
}

export function periodOf(subject: Subject): Period {
  const { periodStart, periodEnd } = subject;
  if (periodStart === null && periodEnd === null) {
    return { kind: 'none' };
  }
  if (periodStart === null || periodEnd === null) {
    return { kind: 'invalid' };
  }
  if (periodStart.getTime() >= periodEnd.getTime()) {
    return { kind: 'invalid' };
  }
  return { kind: 'bounds', start: periodStart, end: periodEnd };
}

   
                                            
  
                                                                                                 
                                                                                                
                                                                                                
                                                                                           
   
export function periodHeld(
  row: SubscriptionRow,
  period: Period,
  fallback: { readonly start: Date; readonly end: Date },
): { readonly start: Date; readonly end: Date } {
  if (period.kind !== 'bounds') {
    return fallback;
  }
  if (
    sameToTheSecond(row.periodStart, period.start) &&
    sameToTheSecond(row.periodEnd, period.end)
  ) {
    return { start: row.periodStart, end: row.periodEnd };
  }
  return { start: period.start, end: period.end };
}

                                                                                                    
export function sameToTheSecond(left: Date, right: Date): boolean {
  return Math.floor(left.getTime() / 1000) === Math.floor(right.getTime() / 1000);
}

export function namesPlan(subject: Subject): boolean {
  return subject.priceId !== null || subject.planCode !== null;
}

export function changed(row: SubscriptionRow, next: SubscriptionRow): boolean {
  return (
    row.planCode !== next.planCode ||
    row.status !== next.status ||
    row.providerCustomerId !== next.providerCustomerId ||
    row.providerSubscriptionId !== next.providerSubscriptionId ||
    row.periodStart.getTime() !== next.periodStart.getTime() ||
    row.periodEnd.getTime() !== next.periodEnd.getTime() ||
    row.cancelAtPeriodEnd !== next.cancelAtPeriodEnd
  );
}

                                                       
export function recordOf(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

                                                        
export function textOf(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}
