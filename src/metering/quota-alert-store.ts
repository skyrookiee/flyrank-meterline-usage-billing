import type { DatabaseClient, Transaction } from '../database/database-client';
import type { UsageDimension } from '../errors/catalogue';

   
                         
  
                                                                                         
                                                                                   
                                                                                        
          
  
                                                                                        
                                                                            
                                                                          
   

                                                                           
const ALERT_TYPE = 'quota_threshold';

export const QUOTA_NOTICE_MESSAGE = 'quota_threshold';

                                            
const ALERT_STATEMENT = `
  INSERT INTO alerts (
    tenant_id, alert_type, severity, message, dedupe_key,
    usage_dimension, threshold_percent, used_quantity, limit_quantity, period_start, period_end
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
  ON CONFLICT (tenant_id, dedupe_key)
    WHERE dedupe_key IS NOT NULL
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
  constructor(private readonly database: DatabaseClient) {}

     
                                                                                     
    
                                                                                         
                                                                                          
                                         
     
  async raise(notice: QuotaNotice): Promise<boolean> {
    return this.database.transaction(async (tx: Transaction) => {
      const answer = await tx.query(ALERT_STATEMENT, [
        notice.tenantId,
        ALERT_TYPE,
        severityOf(notice.threshold),
        messageOf(notice),
        dedupeKeyOf(notice),
        notice.dimension,
        notice.threshold,
        notice.used,
        notice.limit,
        notice.periodStart,
        notice.periodEnd,
      ]);

      if (answer.rowCount === 0) {
        return false;
      }

      await tx.query(
        `INSERT INTO outbox (tenant_id, kind, payload, status, attempts, next_attempt_at)
         VALUES ($1, $2, $3, 'pending', 0, now())`,
        [
          notice.tenantId,
          QUOTA_NOTICE_MESSAGE,
          JSON.stringify({
            tenantId: notice.tenantId,
            dimension: notice.dimension,
            threshold: notice.threshold,
            used: notice.used,
            limit: notice.limit,
            periodStart: notice.periodStart.toISOString(),
            periodEnd: notice.periodEnd.toISOString(),
            severity: severityOf(notice.threshold),
            message: messageOf(notice),
          }),
        ],
      );

      return true;
    });
  }
}

function severityOf(threshold: number): string {
  return threshold >= 100 ? 'critical' : 'warning';
}

   
                                 
  
                                                                                         
                                                            
   
function dedupeKeyOf(notice: QuotaNotice): string {
  return `${ALERT_TYPE}:${notice.dimension}:${notice.threshold}:${notice.periodStart.toISOString()}`;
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
