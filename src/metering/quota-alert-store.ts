import type { DatabaseClient } from '../database/database-client';
import type { UsageDimension } from '../errors/catalogue';

   
                         
  
                                                                                            
                                                                                             
                                                                                          
                                            
  
                                                                                         
                                                                      
   

                                                                           
const ALERT_TYPE = 'quota_threshold';

                                            
const ALERT_STATEMENT = `
  INSERT INTO alerts (
    tenant_id, alert_type, severity, message,
    usage_dimension, threshold_percent, used_quantity, limit_quantity, period_start, period_end
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
  ON CONFLICT (tenant_id, usage_dimension, threshold_percent, period_start)
    WHERE alert_type = 'quota_threshold'
  DO NOTHING
`;

                                                                           
export interface QuotaNotice {
  readonly tenantId: string;
  readonly dimension: UsageDimension;
                                                                          
  readonly threshold: number;
                                                                                  
  readonly used: number;
  readonly limit: number;
  readonly periodStart: Date;
  readonly periodEnd: Date;
}

                                              
export interface QuotaAlertWriter {
     
                       
    
                                                                                          
                                                                         
     
  raise(notice: QuotaNotice): Promise<boolean>;
}

export class QuotaAlertStore implements QuotaAlertWriter {
  constructor(private readonly database: Pick<DatabaseClient, 'query'>) {}

     
                                                                                     
    
                                                                                         
                                                                                          
                                         
     
  async raise(notice: QuotaNotice): Promise<boolean> {
    const answer = await this.database.query(ALERT_STATEMENT, [
      notice.tenantId,
      ALERT_TYPE,
      severityOf(notice.threshold),
      messageOf(notice),
      notice.dimension,
      notice.threshold,
      notice.used,
      notice.limit,
      notice.periodStart,
      notice.periodEnd,
    ]);

    return answer.rowCount > 0;
  }
}

function severityOf(threshold: number): string {
  return threshold >= 100 ? 'critical' : 'warning';
}

function dimensionName(dimension: UsageDimension): string {
  return dimension === 'api_call' ? 'API call' : 'AI token';
}

function messageOf(notice: QuotaNotice): string {
  return (
    `The ${dimensionName(notice.dimension)} usage has reached ` +
    `${notice.threshold}% of the allowance for this period: ${notice.used} of ${notice.limit} used.`
  );
}
