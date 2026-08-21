import type { ReadColumn } from '../database/row-mapper';
import type { ReadValues } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';

   
                                                    
  
                                                                                              
                                                                                             
                                                                                            
                                                      
   

export interface SubscriptionState {
                                                               
  readonly planCode: string;
  readonly status: string;
  readonly periodStart: Date;
  readonly periodEnd: Date;
}

const SUBSCRIPTION_COLUMNS = [
  { name: 'plan_code', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

   
                                                                         
  
                                                                                                
                                                                                              
          
   
export async function findSubscription(
  reads: Pick<ReadLayer, 'list'>,
  tenantId: string,
): Promise<SubscriptionState | undefined> {
  const subscriptions = await reads.list(
    tenantId,
    'subscriptions',
    SUBSCRIPTION_COLUMNS,
    (values: ReadValues<typeof SUBSCRIPTION_COLUMNS>) => ({
      planCode: values.plan_code,
      status: values.status,
      periodStart: values.current_period_start,
      periodEnd: values.current_period_end,
    }),
  );

  return subscriptions[0];
}

                                                                             
export async function readSubscription(
  reads: Pick<ReadLayer, 'list'>,
  tenantId: string,
): Promise<SubscriptionState> {
  const subscription = await findSubscription(reads, tenantId);
  if (subscription === undefined) {
    throw new ServiceError('INTERNAL_ERROR', 'The subscription could not be read.');
  }
  return subscription;
}
