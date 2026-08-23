import type { ProviderSubscription } from '../payments/payment-port';

   
                                   
  
                                                                                                
                                                                                                 
                                                                                                  
                                                 
  
                                                                                                
                                                                                     
   

                                                                          
export interface SubscriptionView {
  readonly planCode: string;
  readonly status: string;
                                                                                   
  readonly currentPeriodStart: string | null;
                                                                                 
  readonly currentPeriodEnd: string | null;
  readonly cancelAtPeriodEnd: boolean;
}

export interface LocalSubscription {
  readonly tenantId: string;
                                                                                      
  readonly providerCustomerId: string | null;
                                                                                          
  readonly providerSubscriptionId: string | null;
  readonly planCode: string;
  readonly status: string;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly cancelAtPeriodEnd: boolean;
}

export type ComparedField =
  'planCode' | 'status' | 'currentPeriodStart' | 'currentPeriodEnd' | 'cancelAtPeriodEnd';

export type MismatchType =
  'plan_mismatch' | 'status_mismatch' | 'period_mismatch' | 'cancellation_mismatch';

                                                                      
export interface DriftDocument extends SubscriptionView {
                                                                                          
  readonly differences: readonly ComparedField[];
}

                                                                            
export interface ReconciliationDrift {
                                                                              
  readonly type: MismatchType;
                                        
  readonly field: ComparedField;
  readonly differences: readonly ComparedField[];
  readonly expected: DriftDocument;
  readonly actual: DriftDocument;
}

   
                                                                            
  
                                                                                            
                                                                                              
                  
   
const COMPARED_FIELDS = [
  'planCode',
  'status',
  'currentPeriodStart',
  'currentPeriodEnd',
  'cancelAtPeriodEnd',
] as const satisfies readonly ComparedField[];

                                                            
const MISMATCH_TYPES = {
  planCode: 'plan_mismatch',
  status: 'status_mismatch',
  currentPeriodStart: 'period_mismatch',
  currentPeriodEnd: 'period_mismatch',
  cancelAtPeriodEnd: 'cancellation_mismatch',
} as const satisfies Record<ComparedField, MismatchType>;

   
                                                                                      
  
                                                                                                 
                                                                                                  
                           
   
export function compareViews(
  local: SubscriptionView,
  provider: SubscriptionView,
): ReconciliationDrift | null {
  const expected = normalise(local);
  const actual = normalise(provider);
  const differences = COMPARED_FIELDS.filter((field) => expected[field] !== actual[field]);

  const field = differences[0];
  if (field === undefined) {
    return null;
  }

  return {
    type: MISMATCH_TYPES[field],
    field,
    differences,
    expected: { ...expected, differences },
    actual: { ...actual, differences },
  };
}

                                                                              
export function viewOfProvider(subscription: ProviderSubscription): SubscriptionView {
  return normalise({
    planCode: subscription.planCode,
    status: subscription.status,
    currentPeriodStart: subscription.periodStart,
    currentPeriodEnd: subscription.periodEnd,
    cancelAtPeriodEnd: subscription.cancelled,
  });
}

                                                                                  
export function viewOfLocal(row: LocalSubscription): SubscriptionView {
  return normalise({
    planCode: row.planCode,
    status: row.status,
    currentPeriodStart: row.periodStart.toISOString(),
    currentPeriodEnd: row.periodEnd.toISOString(),
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
  });
}

   
                                                  
  
                                                                                                
                                                      
   
function normalise(view: SubscriptionView): SubscriptionView {
  return {
    ...view,
    currentPeriodStart: toTheSecond(view.currentPeriodStart),
    currentPeriodEnd: toTheSecond(view.currentPeriodEnd),
  };
}

                                         
function toTheSecond(instant: string | null): string | null {
  if (instant === null) {
    return null;
  }
  const parsed = Date.parse(instant);
  if (Number.isNaN(parsed)) {
    return instant;
  }
  return new Date(Math.floor(parsed / 1000) * 1000).toISOString();
}
