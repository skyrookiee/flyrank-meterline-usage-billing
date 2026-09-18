import { renderUsd } from '../costing/cost-engine';
import type { DatabaseClient } from '../database/database-client';

   
                                                                
  
                                                                                         
                                                                                      
                          
  
                                                                                        
                                                                                      
                                                                            
   

                                                              
const ALERT_TYPE = 'invoice_ready';

export const BILL_READY_MESSAGE = 'invoice_ready';

                                            
const ALERT_STATEMENT = `
  INSERT INTO alerts (tenant_id, alert_type, severity, message, dedupe_key)
  VALUES ($1, $2, 'info', $3, $4)
  ON CONFLICT (tenant_id, dedupe_key)
    WHERE dedupe_key IS NOT NULL
  DO NOTHING
`;

                                                                       
export interface BillNotice {
  readonly tenantId: string;
                                                    
  readonly invoiceNumber: string;
                                                       
  readonly period: string;
                                          
  readonly amountNano: number;
  readonly currency: string;
  readonly dueAt: Date;
}

                                                     
export interface BillNoticeWriter {
     
                       
    
                                                                                      
                                           
     
  raise(notice: BillNotice): Promise<boolean>;
}

export class InvoiceNoticeStore implements BillNoticeWriter {
  constructor(private readonly database: DatabaseClient) {}

     
                                                                    
    
                                                                                    
                                                         
     
  async raise(notice: BillNotice): Promise<boolean> {
    return this.database.transaction(async (tx) => {
      const answer = await tx.query(ALERT_STATEMENT, [
        notice.tenantId,
        ALERT_TYPE,
        messageOf(notice),
        dedupeKeyOf(notice),
      ]);

      if (answer.rowCount === 0) {
        return false;
      }

      await tx.query(
        `INSERT INTO outbox (tenant_id, kind, payload, status, attempts, next_attempt_at)
         VALUES ($1, $2, $3, 'pending', 0, now())`,
        [
          notice.tenantId,
          BILL_READY_MESSAGE,
          JSON.stringify({
            tenantId: notice.tenantId,
            period: notice.period,
            invoice: notice.invoiceNumber,
            amountNano: notice.amountNano,
            amountUsd: renderUsd(notice.amountNano),
            currency: notice.currency,
            dueAt: notice.dueAt.toISOString(),
            statement: `/v1/statements?period=${notice.period}`,
            invoiceUrl: `/v1/invoices/${encodeURIComponent(notice.invoiceNumber)}`,
          }),
        ],
      );

      return true;
    });
  }
}

                                     
function dedupeKeyOf(notice: BillNotice): string {
  return `${ALERT_TYPE}:${notice.invoiceNumber}`;
}

function messageOf(notice: BillNotice): string {
  return (
    `The invoice ${notice.invoiceNumber} for ${notice.period} is ready: ` +
    `${renderUsd(notice.amountNano)} ${notice.currency}, due ${notice.dueAt.toISOString().slice(0, 10)}.`
  );
}
