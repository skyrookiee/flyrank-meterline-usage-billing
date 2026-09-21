   
                                                           
  
                                                                                        
                                                                                              
                
   

import type { Provider } from '@nestjs/common';
import { CLOCK } from './clock';
import type { Clock } from './clock';
import type { ServiceConfiguration } from './config/configuration';
import { SERVICE_CONFIGURATION } from './config/configuration';
import { PlanCatalogue } from './costing/plan-catalogue';
import { Metrics } from './observability/metrics';
import { InvoiceService } from './invoicing/invoice-service';
import { OperatorListing } from './operations/operator-listing';
import { DatabaseClient } from './database/database-client';
import { ReadLayer } from './database/read-layer';
import { TenantStateReader } from './identity/tenant-state';
import { TenantStatusStore } from './identity/tenant-status';
import { MeteringCommand } from './metering/metering-command';
import { QuotaAlertStore } from './metering/quota-alert-store';
import { UsageLedger } from './metering/usage-ledger';
import { UsageReservations } from './metering/usage-reservations';
import { UsageAdjustments } from './metering/usage-adjustments';
import { UsageListing } from './metering/usage-listing';
import { UsageCorrection } from './metering/usage-correction';
import { AuditStore } from './operations/audit-store';
import { DEFAULT_OUTPUT_TOKEN_BUDGET } from './quota/admission';
import { QuotaService } from './quota/quota-service';
import { UsageReport } from './reporting/usage-report';
import { Statement } from './reporting/statement';
import { StatementLines } from './reporting/statement-lines';
import { Dashboard } from './reporting/dashboard';

   
                                   
  
                                                       
   
export function providers(): Provider[] {
  return [
    {
      provide: UsageLedger,
      inject: [DatabaseClient, ReadLayer, CLOCK],
      useFactory: (database: DatabaseClient, reads: ReadLayer, clock: Clock) =>
        new UsageLedger(database, reads, clock),
    },
    {
      provide: UsageListing,
      inject: [ReadLayer],
      useFactory: (reads: ReadLayer) => new UsageListing(reads),
    },
    {
      provide: PlanCatalogue,
      inject: [ReadLayer],
      useFactory: (reads: ReadLayer) => new PlanCatalogue(reads),
    },
    {
      provide: UsageCorrection,
      inject: [UsageAdjustments, AuditStore],
      useFactory: (adjustments: UsageAdjustments, audit: AuditStore) =>
        new UsageCorrection(adjustments, audit),
    },
    {
      provide: UsageAdjustments,
      inject: [DatabaseClient, ReadLayer],
      useFactory: (database: DatabaseClient, reads: ReadLayer) =>
        new UsageAdjustments(database, reads),
    },
    {
      provide: UsageReport,
      inject: [
        ReadLayer,
        UsageLedger,
        PlanCatalogue,
        TenantStateReader,
        UsageAdjustments,
        SERVICE_CONFIGURATION,
      ],
      useFactory: (
        reads: ReadLayer,
        ledger: UsageLedger,
        catalogue: PlanCatalogue,
        tenants: TenantStateReader,
        adjustments: UsageAdjustments,
        configuration: ServiceConfiguration,
      ) =>
        new UsageReport(reads, ledger, catalogue, tenants, adjustments, {
          floorMs: configuration.projectionFloorMs,
          maxFactor: configuration.projectionMaxFactor,
        }),
    },
    {
      provide: StatementLines,
      inject: [ReadLayer],
      useFactory: (reads: ReadLayer) => new StatementLines(reads),
    },
    {
      provide: Statement,
      inject: [
        ReadLayer,
        PlanCatalogue,
        UsageLedger,
        StatementLines,
        TenantStateReader,
        UsageAdjustments,
      ],
      useFactory: (
        reads: ReadLayer,
        catalogue: PlanCatalogue,
        ledger: UsageLedger,
        lines: StatementLines,
        tenants: TenantStateReader,
        adjustments: UsageAdjustments,
      ) => new Statement(reads, catalogue, ledger, lines, tenants, adjustments),
    },
    {
      provide: Dashboard,
      inject: [UsageReport, InvoiceService, OperatorListing],
      useFactory: (report: UsageReport, invoices: InvoiceService, alerts: OperatorListing) =>
        new Dashboard(report, invoices, alerts),
    },
    {
      provide: UsageReservations,
      inject: [DatabaseClient, ReadLayer, CLOCK, SERVICE_CONFIGURATION],
      useFactory: (
        database: DatabaseClient,
        reads: ReadLayer,
        clock: Clock,
        validated: ServiceConfiguration,
      ) =>
        new UsageReservations(
          database,
          reads,
          clock,
          validated.reservationTtlSeconds,
          validated.maxOutputTokens ?? DEFAULT_OUTPUT_TOKEN_BUDGET,
        ),
    },
    {
      provide: QuotaService,
      inject: [
        UsageLedger,
        ReadLayer,
        PlanCatalogue,
        CLOCK,
        SERVICE_CONFIGURATION,
        DatabaseClient,
        TenantStatusStore,
        UsageReservations,
      ],
      useFactory: (
        ledger: UsageLedger,
        reads: ReadLayer,
        catalogue: PlanCatalogue,
        clock: Clock,
        validated: ServiceConfiguration,
        database: DatabaseClient,
        tenants: TenantStatusStore,
        reservations: UsageReservations,
      ) =>
        new QuotaService(
          ledger,
          reads,
          catalogue,
          clock,
          validated.maxOutputTokens ?? DEFAULT_OUTPUT_TOKEN_BUDGET,
          database,
          tenants,
          reservations,
        ),
    },
    {
      provide: TenantStatusStore,
      inject: [DatabaseClient],
      useFactory: (database: DatabaseClient) => new TenantStatusStore(database),
    },
    {
      provide: QuotaAlertStore,
      inject: [DatabaseClient],
      useFactory: (database: DatabaseClient) => new QuotaAlertStore(database),
    },
    {
      provide: MeteringCommand,
      inject: [
        UsageLedger,
        QuotaService,
        PlanCatalogue,
        ReadLayer,
        DatabaseClient,
        QuotaAlertStore,
        Metrics,
      ],
      useFactory: (
        ledger: UsageLedger,
        quota: QuotaService,
        catalogue: PlanCatalogue,
        reads: ReadLayer,
        database: DatabaseClient,
        alerts: QuotaAlertStore,
        metrics: Metrics,
      ) => new MeteringCommand(ledger, quota, catalogue, reads, database, alerts, metrics),
    },
  ];
}
