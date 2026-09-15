   
                                                          
  
                                                                                        
                                                                                        
                                                            
   

import type { Provider } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { APP_GUARD } from '@nestjs/core';
import { SERVICE_CONFIGURATION } from './config/configuration';
import type { ServiceConfiguration } from './config/configuration';
import { DatabaseClient } from './database/database-client';
import { ReadLayer } from './database/read-layer';
import { ErrorContractFilter } from './errors/error-contract.filter';
import { RequestIdMiddleware } from './http/request-id.middleware';
import { RateLimitGuard } from './http/rate-limit.guard';
import { RateLimiter } from './http/rate-limit';
import { ApiKeyService } from './identity/api-key-service';
import { ApiKeyStore } from './identity/api-key-store';
import { AuthenticationGuard } from './identity/authentication.guard';
import { PlatformAdminGuard } from './identity/platform-admin.guard';
import { AdminActions } from './operations/admin-actions';
import { AuditStore } from './operations/audit-store';
import { PlanCatalogue } from './costing/plan-catalogue';
import { InvoiceStore } from './invoicing/invoice-store';
import { CreditNotes } from './invoicing/credit-notes';
import { ReconciliationActions } from './operations/reconciliation-actions';
import { CLOCK } from './clock';
import type { Clock } from './clock';
import { PAYMENT_PROVIDER } from './payments/payment-port';
import type { PaymentProviderPort } from './payments/payment-port';
import { Metrics } from './observability/metrics';

   
                                   
  
                                                       
   
export function providers(): Provider[] {
  return [
    {
      provide: ApiKeyStore,
      inject: [DatabaseClient, ReadLayer],
      useFactory: (database: DatabaseClient, reads: ReadLayer) => new ApiKeyStore(database, reads),
    },
    {
      provide: ApiKeyService,
      inject: [ApiKeyStore, AuditStore],
      useFactory: (store: ApiKeyStore, audit: AuditStore) => new ApiKeyService(store, audit),
    },
    {
      provide: AuditStore,
      inject: [DatabaseClient, ReadLayer],
      useFactory: (database: DatabaseClient, reads: ReadLayer) => new AuditStore(database, reads),
    },
    {
      provide: AdminActions,
      inject: [DatabaseClient, ReadLayer, PlanCatalogue, InvoiceStore, CreditNotes, AuditStore],
      useFactory: (
        database: DatabaseClient,
        reads: ReadLayer,
        catalogue: PlanCatalogue,
        invoices: InvoiceStore,
        credits: CreditNotes,
        audit: AuditStore,
      ) => new AdminActions(database, reads, catalogue, invoices, credits, audit),
    },
    {
      provide: PlatformAdminGuard,
      inject: [ReadLayer],
      useFactory: (reads: ReadLayer) => new PlatformAdminGuard(reads),
    },
    {
      provide: ReconciliationActions,
      inject: [DatabaseClient, ReadLayer, PAYMENT_PROVIDER, PlanCatalogue, CLOCK, AuditStore],
      useFactory: (
        database: DatabaseClient,
        reads: ReadLayer,
        provider: PaymentProviderPort,
        catalogue: PlanCatalogue,
        clock: Clock,
        audit: AuditStore,
      ) => new ReconciliationActions(database, reads, provider, catalogue, clock, audit),
    },
    {
      provide: RateLimiter,
      inject: [SERVICE_CONFIGURATION],
      useFactory: (validated: ServiceConfiguration) =>
        new RateLimiter(validated.rateLimitPerMinute, validated.rateLimitBurst),
    },
    {
      provide: Metrics,
      useFactory: () => new Metrics(),
    },
    {
      provide: APP_GUARD,
      useClass: AuthenticationGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
    RequestIdMiddleware,
    ErrorContractFilter,
    { provide: APP_FILTER, useExisting: ErrorContractFilter },
  ];
}
