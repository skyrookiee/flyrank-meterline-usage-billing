import type { Clock } from '../clock';
import type { InvoiceService } from '../invoicing/invoice-service';
import type { InvoiceStore } from '../invoicing/invoice-store';
import type { BillNoticeWriter } from '../invoicing/invoice-notice';
import type { Job } from './job-runner';

   
                   
  
                                                                                       
                                                                                         
                  
  
                                                                                     
                                                                                  
  
                                                                                    
                                                                                        
                                                                
   
export class InvoiceFinalizeJob implements Job {
  readonly name = 'invoice-finalize';

  constructor(
    private readonly store: InvoiceStore,
    private readonly invoices: InvoiceService,
    private readonly clock: Clock,
    private readonly notices?: BillNoticeWriter,
  ) {}

                                                                       
  async body(): Promise<void> {
    const now = this.clock.now();

    for (const period of await this.store.closedPeriods(now)) {
      const existing = await this.store.findByPeriod(period.tenantId, period.periodStart);
      if (existing !== undefined) {
        continue;
      }

      const invoice = await this.invoices.finalize(period.tenantId, period.periodStart);

      await this.notices?.raise({
        tenantId: period.tenantId,
        invoiceNumber: invoice.number,
        period: invoice.period.code,
        amountNano: invoice.totals.totalNano,
        currency: invoice.totals.currency,
        dueAt: new Date(invoice.dueAt),
      });
    }
  }
}
