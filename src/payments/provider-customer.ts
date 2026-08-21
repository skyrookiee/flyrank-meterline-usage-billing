import type { Transaction } from '../database/database-client';
import type { ReadColumn } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';

   
                                 
  
                                                                                            
                                                                                               
                                                                                                
      
   

const SUBSCRIPTION_COLUMNS = [
  { name: 'id', kind: 'uuid' },
] as const satisfies readonly ReadColumn[];

export class ProviderCustomerBinder {
  constructor(
    private readonly database: Pick<Transaction, 'query'>,
    private readonly reads: Pick<ReadLayer, 'list'>,
  ) {}

     
                                                                                     
    
                                                                                                 
                                                                                              
                                                                                              
                                      
     
  async record(tenantId: string, customerId: string): Promise<void> {
    const rows = await this.reads.list(
      tenantId,
      'subscriptions',
      SUBSCRIPTION_COLUMNS,
      (values) => values.id,
    );

    const subscription = rows[0];
    if (subscription === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The subscription could not be read.');
    }

    await this.database.query('UPDATE subscriptions SET provider_customer_id = $2 WHERE id = $1', [
      subscription,
      customerId,
    ]);
  }
}
