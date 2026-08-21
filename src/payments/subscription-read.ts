import type { ReadColumn, ReadValues } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';

   
                                
  
                                                                                                
                                                                                                 
                                                                                         
  
                                                                                                  
                                                                                       
                                                                          
   

export interface SubscriptionBody {
  readonly planCode: string;
                                                                         
  readonly status: string;
  readonly currentPeriodStart: string;
  readonly currentPeriodEnd: string;
  readonly cancelAtPeriodEnd: boolean;
                                                                             
  readonly providerCustomerId?: string;
                                                                                 
  readonly providerSubscriptionId?: string;
}

const SUBSCRIPTION_COLUMNS = [
  { name: 'plan_code', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'provider_customer_id', kind: 'optional_text' },
  { name: 'provider_subscription_id', kind: 'optional_text' },
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
  { name: 'cancel_at_period_end', kind: 'boolean' },
] as const satisfies readonly ReadColumn[];

interface SubscriptionRow {
  readonly planCode: string;
  readonly status: string;
  readonly providerCustomerId: string | null;
  readonly providerSubscriptionId: string | null;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly cancelAtPeriodEnd: boolean;
}

export class SubscriptionRead {
  constructor(private readonly reads: Pick<ReadLayer, 'list'>) {}

     
                                                          
    
                                                                                                
                                                                                              
          
     
  async read(tenantId: string): Promise<SubscriptionBody> {
    const rows = await this.reads.list(
      tenantId,
      'subscriptions',
      SUBSCRIPTION_COLUMNS,
      toSubscription,
    );

    const row = rows[0];
    if (row === undefined) {
      throw new ServiceError('NOT_FOUND', 'The requested resource does not exist.');
    }

    return {
      planCode: row.planCode,
      status: row.status,
      currentPeriodStart: row.periodStart.toISOString(),
      currentPeriodEnd: row.periodEnd.toISOString(),
      cancelAtPeriodEnd: row.cancelAtPeriodEnd,
      ...(row.providerCustomerId === null ? {} : { providerCustomerId: row.providerCustomerId }),
      ...(row.providerSubscriptionId === null
        ? {}
        : { providerSubscriptionId: row.providerSubscriptionId }),
    };
  }
}

function toSubscription(values: ReadValues<typeof SUBSCRIPTION_COLUMNS>): SubscriptionRow {
  return {
    planCode: values.plan_code,
    status: values.status,
    providerCustomerId: values.provider_customer_id,
    providerSubscriptionId: values.provider_subscription_id,
    periodStart: values.current_period_start,
    periodEnd: values.current_period_end,
    cancelAtPeriodEnd: values.cancel_at_period_end,
  };
}
