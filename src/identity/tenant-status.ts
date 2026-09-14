import type { Transaction } from '../database/database-client';
import { ServiceError } from '../errors/service-error';

   
                            
  
                                                                                         
                                                                                          
                                                                                            
  
                                                                                            
                                                           
   
export interface TenantStatusReader {
  status(tenantId: string): Promise<string>;
}

                                                     
export class TenantStatusStore implements TenantStatusReader {
  constructor(private readonly database: Pick<Transaction, 'query'>) {}

  async status(tenantId: string): Promise<string> {
    const answer = await this.database.query('SELECT status FROM tenants WHERE id = $1', [
      tenantId,
    ]);

    const row = answer.rows[0];
    if (row === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The tenant could not be read.');
    }
    return String(row['status']);
  }
}
