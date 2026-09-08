   
                                                                                  
  
                                                                                         
                                                                                      
                                              
   

import type { ReadColumn } from '../database/row-mapper';
import type { ReadValues } from '../database/row-mapper';
import type { ProviderEvent } from './provider-event-receipt';

                                             
export const CHECKOUT_COMPLETED = 'checkout.session.completed';

                                                    
export const SUBSCRIPTION_UPDATED = 'subscription.updated';

                                                    
export const SUBSCRIPTION_DELETED = 'subscription.deleted';

                                                       
export const STATUSES = ['active', 'past_due', 'canceled'] as const;

export const SUBSCRIPTION_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'plan_code', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'provider_customer_id', kind: 'optional_text' },
  { name: 'provider_subscription_id', kind: 'optional_text' },
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
  { name: 'cancel_at_period_end', kind: 'boolean' },
] as const satisfies readonly ReadColumn[];

export const PLAN_CODE_COLUMNS = [
  { name: 'code', kind: 'text' },
] as const satisfies readonly ReadColumn[];

export const SUBSCRIPTION_NAMES = SUBSCRIPTION_COLUMNS.map((column) => column.name).join(', ');

export interface SubscriptionRow {
  readonly id: string;
  readonly tenantId: string;
  readonly planCode: string;
  readonly status: string;
  readonly providerCustomerId: string | null;
  readonly providerSubscriptionId: string | null;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly cancelAtPeriodEnd: boolean;
}

                                                                                      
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

  const metadata = recordOf(object['metadata']);
  return {
    providerSubscriptionId:
      event.type === CHECKOUT_COMPLETED ? textOf(object['subscription']) : textOf(object['id']),
    providerCustomerId: textOf(object['customer']),
    planCode:
      metadata === null ? null : (textOf(metadata['plan_code']) ?? textOf(metadata['planCode'])),
    priceId: priceOf(object),
    status: statusOf(object),
    periodStart: instantOf(object['current_period_start']),
    periodEnd: instantOf(object['current_period_end']),
    cancelAtPeriodEnd:
      object['cancel_at_period_end'] === true
        ? true
        : object['cancel_at_period_end'] === false
          ? false
          : null,
    sessionTenantId: sessionTenantOf(metadata),
  };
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

   
                                                                 
  
                                                                                                 
                                                                                         
                                                                          
   
export function sessionTenantOf(metadata: Record<string, unknown> | null): string | null {
  if (metadata === null) {
    return null;
  }
  const tenantId = textOf(metadata['tenantId']);
  if (tenantId === null || textOf(metadata['planCode']) === null) {
    return null;
  }
  return tenantId;
}

export function priceOf(object: Record<string, unknown>): string | null {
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

export function toSubscription(values: ReadValues<typeof SUBSCRIPTION_COLUMNS>): SubscriptionRow {
  return {
    id: values.id,
    tenantId: values.tenant_id,
    planCode: values.plan_code,
    status: values.status,
    providerCustomerId: values.provider_customer_id,
    providerSubscriptionId: values.provider_subscription_id,
    periodStart: values.current_period_start,
    periodEnd: values.current_period_end,
    cancelAtPeriodEnd: values.cancel_at_period_end,
  };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

                                                       
export function recordOf(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

                                                        
export function textOf(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

                                                                  
export function instantOf(value: unknown): Date | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value * 1000);
  }
  if (typeof value === 'string' && value !== '') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}
