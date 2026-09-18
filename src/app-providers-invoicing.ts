import type { Provider } from '@nestjs/common';
import { CLOCK } from './clock';
import type { Clock } from './clock';
import type { ServiceConfiguration } from './config/configuration';
import { SERVICE_CONFIGURATION } from './config/configuration';
import { PlanCatalogue } from './costing/plan-catalogue';
import { DatabaseClient } from './database/database-client';
import { ReadLayer } from './database/read-layer';
import { TenantStateReader } from './identity/tenant-state';
import { InvoiceFinalizeJob } from './jobs/invoice-finalize';
import { InvoiceService } from './invoicing/invoice-service';
import { InvoiceStore } from './invoicing/invoice-store';
import { AuditStore } from './operations/audit-store';
import { UsageLedger } from './metering/usage-ledger';
import { UsageAdjustments } from './metering/usage-adjustments';
import { CreditNotes } from './invoicing/credit-notes';
import { InvoiceNoticeStore } from './invoicing/invoice-notice';

   
                                             
  
                                                                                         
                                                                                        
                
   
export function providers(): Provider[] {
  return [
    {
      provide: InvoiceStore,
      inject: [DatabaseClient, ReadLayer],
      useFactory: (database: DatabaseClient, reads: ReadLayer) => new InvoiceStore(database, reads),
    },
    {
      provide: CreditNotes,
      inject: [DatabaseClient, ReadLayer],
      useFactory: (database: DatabaseClient, reads: ReadLayer) => new CreditNotes(database, reads),
    },
    {
      provide: InvoiceService,
      inject: [
        InvoiceStore,
        ReadLayer,
        UsageLedger,
        PlanCatalogue,
        TenantStateReader,
        SERVICE_CONFIGURATION,
        UsageAdjustments,
        CreditNotes,
        AuditStore,
      ],
      useFactory: (
        store: InvoiceStore,
        reads: ReadLayer,
        ledger: UsageLedger,
        catalogue: PlanCatalogue,
        tenants: TenantStateReader,
        configuration: ServiceConfiguration,
        adjustments: UsageAdjustments,
        credits: CreditNotes,
        audit: AuditStore,
      ) =>
        new InvoiceService(
          store,
          reads,
          ledger,
          catalogue,
          tenants,
          configuration,
          adjustments,
          credits,
          audit,
        ),
    },
    {
      provide: InvoiceNoticeStore,
      inject: [DatabaseClient],
      useFactory: (database: DatabaseClient) => new InvoiceNoticeStore(database),
    },
    {
      provide: InvoiceFinalizeJob,
      inject: [InvoiceStore, InvoiceService, CLOCK, InvoiceNoticeStore],
      useFactory: (
        store: InvoiceStore,
        invoices: InvoiceService,
        clock: Clock,
        notices: InvoiceNoticeStore,
      ) => new InvoiceFinalizeJob(store, invoices, clock, notices),
    },
  ];
}
