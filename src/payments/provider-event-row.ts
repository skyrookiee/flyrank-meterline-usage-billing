import type { ReadColumn } from '../database/row-mapper';
import type { ReadValues } from '../database/row-mapper';

   
                                               
  
                                                                                       
                                                                                       
                                                                                     
   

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
  { name: 'last_provider_event_at', kind: 'optional_timestamp' },
  { name: 'last_provider_event_id', kind: 'optional_text' },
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
  readonly lastProviderEventAt: Date | null;
  readonly lastProviderEventId: string | null;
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
    lastProviderEventAt: values.last_provider_event_at,
    lastProviderEventId: values.last_provider_event_id,
  };
}
