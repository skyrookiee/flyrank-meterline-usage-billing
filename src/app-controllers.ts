import { AdminController } from './operations/admin.controller';
import { ApiKeyController } from './identity/api-key.controller';
import { AuditController } from './operations/audit.controller';
import { DashboardController } from './reporting/dashboard.controller';
import { BillingController } from './payments/billing.controller';
import { CheckoutController } from './payments/checkout.controller';
import { GenerateController } from './ai/generate.controller';
import { HealthController } from './health/health.controller';
import { InvoiceController } from './invoicing/invoice.controller';
import { LoginController } from './identity/login.controller';
import { MeController } from './identity/me.controller';
import { MeterController } from './metering/meter.controller';
import { MetricsController } from './observability/metrics.controller';
import { OpenApiController } from './http/openapi.controller';
import { OperatorController } from './operations/operator.controller';
import { PlansController } from './costing/plans.controller';
import { ReconciliationController } from './operations/reconciliation.controller';
import { RegistrationController } from './identity/registration.controller';
import { StatementController } from './reporting/statement.controller';
import { UsageEventsController } from './metering/usage-events.controller';
import { UsageReportController } from './reporting/usage-report.controller';
import { WebhookController } from './payments/webhook.controller';

   
                                      
  
                                                                                         
                                                                                           
                                
   
export const SERVICE_CONTROLLERS = [
  AdminController,
  ApiKeyController,
  AuditController,
  BillingController,
  CheckoutController,
  DashboardController,
  GenerateController,
  HealthController,
  InvoiceController,
  LoginController,
  MeController,
  MeterController,
  MetricsController,
  OpenApiController,
  OperatorController,
  PlansController,
  ReconciliationController,
  RegistrationController,
  StatementController,
  UsageEventsController,
  UsageReportController,
  WebhookController,
] as const;

   
                                                                                         
                      
  
                                                                                      
                                                                                       
                                                                                     
   
export function servedControllers(
  metricsEnabled: boolean,
): readonly (typeof SERVICE_CONTROLLERS)[number][] {
  return SERVICE_CONTROLLERS.filter(
    (controller) => metricsEnabled || controller !== MetricsController,
  );
}
