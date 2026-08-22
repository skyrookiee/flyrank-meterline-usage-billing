import type { DatabaseClient } from '../database/database-client';
import type { PeriodBounds } from '../reporting/usage-report';
import type { RollupRow } from './usage-rollup';

   
                    
  
                                                                                              
                                                                                            
                                                                                                
                                                                                           
                                                                                                 
                                                        
   

export interface RollupCoverage {
  readonly tenantId: string;
                                               
  readonly periods: readonly PeriodBounds[];
}

   
                                         
  
                                                                                              
                                                                            
   
const COVERAGE_STATEMENT = `
  SELECT tenant_id, period_start, period_end
  FROM usage_events
  GROUP BY tenant_id, period_start, period_end
  ORDER BY tenant_id, period_start
`;

   
                                                  
  
                                                                                                 
                                                                                               
   
const UPSERT_STATEMENT = `
  INSERT INTO usage_rollups (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
  VALUES ($1, $2, $3, $4, $5, $6)
  ON CONFLICT (tenant_id, period_start, usage_dimension)
  DO UPDATE SET period_end = EXCLUDED.period_end,
                quantity = EXCLUDED.quantity,
                cost_nano = EXCLUDED.cost_nano,
                computed_at = now()
`;

export class RollupStore {
  constructor(private readonly database: DatabaseClient) {}

     
                                                                                 
    
                                                                                               
                                        
     
  async coverage(): Promise<RollupCoverage[]> {
    const answer = await this.database.query(COVERAGE_STATEMENT);
    const byTenant = new Map<string, PeriodBounds[]>();

    for (const row of answer.rows) {
      const tenantId = String(row['tenant_id']);
      const periods = byTenant.get(tenantId) ?? [];
      periods.push({
        start: toDate(row['period_start']),
        end: toDate(row['period_end']),
      });
      byTenant.set(tenantId, periods);
    }

    return [...byTenant].map(([tenantId, periods]) => ({ tenantId, periods }));
  }

     
                                                                           
    
                                                                                          
                                                              
     
  async write(tenantId: string, period: PeriodBounds, row: RollupRow): Promise<void> {
    await this.database.transaction(async (tx) => {
      await tx.query(UPSERT_STATEMENT, [
        tenantId,
        period.start,
        period.end,
        row.dimension,
        row.quantity,
        row.costNano,
      ]);
    });
  }
}

function toDate(value: unknown): Date {
  return value instanceof Date ? value : new Date(String(value));
}
