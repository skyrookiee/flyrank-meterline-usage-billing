   
                          
  
                                                                                     
                                                                                       
   

import { DynamicModule } from '@nestjs/common';
import { MiddlewareConsumer } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { RequestMethod } from '@nestjs/common';
import type { NestModule } from '@nestjs/common';
import { GenerateController } from './ai/generate.controller';
import type { ServiceConfiguration } from './config/configuration';
import { SERVICE_CONFIGURATION } from './config/configuration';
import { PlansController } from './costing/plans.controller';
import { HealthModule } from './health/health.module';
import { RequestIdMiddleware } from './http/request-id.middleware';
import { OperatorController } from './operations/operator.controller';
import { AuditController } from './operations/audit.controller';
import { AdminController } from './operations/admin.controller';
import { ReconciliationController } from './operations/reconciliation.controller';
import { LoginController } from './identity/login.controller';
import { MeController } from './identity/me.controller';
import { ApiKeyController } from './identity/api-key.controller';
import { MetricsController } from './observability/metrics.controller';
import { RegistrationController } from './identity/registration.controller';
import { MeterController } from './metering/meter.controller';
import { UsageEventsController } from './metering/usage-events.controller';
import { CheckoutController } from './payments/checkout.controller';
import { BillingController } from './payments/billing.controller';
import { OpenApiController } from './http/openapi.controller';
import { WebhookController } from './payments/webhook.controller';
import { UsageReportController } from './reporting/usage-report.controller';
import { StatementController } from './reporting/statement.controller';
import { InvoiceController } from './invoicing/invoice.controller';
import { providers as coreProviders } from './app-providers-core';
import { providers as guardProviders } from './app-providers-guards';
import { providers as invoicingProviders } from './app-providers-invoicing';
import { providers as jobProviders } from './app-providers-jobs';
import { providers as meteringProviders } from './app-providers-metering';
import { providers as serviceProviders } from './app-providers-services';

   
                          
  
                                                                                    
                                                                                     
                                                               
   
@Module({})
export class AppModule implements NestModule {
  static forService(config: ServiceConfiguration): DynamicModule {
    return {
      module: AppModule,
      imports: [HealthModule],
      controllers: [
        RegistrationController,
        LoginController,
        MeController,
        ApiKeyController,
        MeterController,
        GenerateController,
        UsageEventsController,
        UsageReportController,
        StatementController,
        InvoiceController,
        PlansController,
        CheckoutController,
        BillingController,
        OpenApiController,
        WebhookController,
        OperatorController,
        AuditController,
        AdminController,
        ReconciliationController,
        ...(config.metricsEnabled ? [MetricsController] : []),
      ],
      providers: [
        { provide: SERVICE_CONFIGURATION, useValue: config },
        ...coreProviders(),
        ...meteringProviders(),
        ...serviceProviders(),
        ...jobProviders(),
        ...invoicingProviders(),
        ...guardProviders(),
      ],
    };
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
