import { DynamicModule, MiddlewareConsumer, Module, RequestMethod } from '@nestjs/common';
import type { NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AiConcurrency } from './ai/concurrency';
import { GenerateAction } from './ai/generate-action';
import { GenerateController } from './ai/generate.controller';
import { ProviderAdapter } from './ai/provider-adapter';
import { normaliseUsage } from './ai/usage-normaliser';
import { CLOCK, SYSTEM_CLOCK } from './clock';
import type { Clock } from './clock';
import type { ServiceConfiguration } from './config/configuration';
import { SERVICE_CONFIGURATION } from './config/configuration';
import {
  JOB_BACKOFF_BASE_MS,
  JOB_BACKOFF_CEILING_MS,
  JOB_MAX_ATTEMPTS,
} from './config/configuration';
import { PlanCatalogue } from './costing/plan-catalogue';
import { PlansController } from './costing/plans.controller';
import { DatabaseClient } from './database/database-client';
import { ErrorContractFilter } from './errors/error-contract.filter';
import { HealthModule } from './health/health.module';
import { RequestIdMiddleware } from './http/request-id.middleware';
import { JobRecords } from './jobs/job-records';
import { JobRunner } from './jobs/job-runner';
import { JobScheduler, DEFAULT_TICK_MS } from './jobs/job-scheduler';
import { jobDefinitions, JOB_DEFINITIONS } from './jobs/registry';
import type { JobDefinition } from './jobs/registry';
import { RollupStore } from './jobs/rollup-store';
import { ReconciliationStore } from './jobs/reconciliation-store';
import { OperatorListing } from './operations/operator-listing';
import { OperatorController } from './operations/operator.controller';
import { writeLog } from './logging/logger';
import { PostgresJobLock } from './jobs/postgres-job-lock';
import { ReadLayer } from './database/read-layer';
import { AccessTokenService } from './identity/access-token';
import { AuthenticationGuard } from './identity/authentication.guard';
import { LoginController } from './identity/login.controller';
import { LoginService } from './identity/login';
import { MeController } from './identity/me.controller';
import { CurrentPrincipalQuery } from './identity/current-principal';
import { PasswordHasher } from './identity/password-hasher';
import { RegistrationController } from './identity/registration.controller';
import { RegistrationService } from './identity/registration';
import { TenantCreator } from './identity/tenant-creation';
import { TenantStateReader } from './identity/tenant-state';
import { MeterController } from './metering/meter.controller';
import { MeteringCommand } from './metering/metering-command';
import { QuotaAlertStore } from './metering/quota-alert-store';
import { UsageLedger } from './metering/usage-ledger';
import { UsageEventsController } from './metering/usage-events.controller';
import { UsageListing } from './metering/usage-listing';
import { PaymentAdapter } from './payments/payment-adapter';
import { CheckoutAction } from './payments/checkout-action';
import { CheckoutController } from './payments/checkout.controller';
import { ProviderCustomerBinder } from './payments/provider-customer';
import { ProviderEventAction } from './payments/provider-event-action';
import { ProviderEventEffects } from './payments/provider-event-effects';
import { ProviderEventReceipts } from './payments/provider-event-receipt';
import { SignatureVerifier } from './payments/signature-verifier';
import { SubscriptionRead } from './payments/subscription-read';
import { SubscriptionController } from './payments/subscription.controller';
import { WebhookController } from './payments/webhook.controller';
import { DEFAULT_OUTPUT_TOKEN_BUDGET } from './quota/admission';
import { QuotaService } from './quota/quota-service';
import { UsageReport } from './reporting/usage-report';
import { UsageReportController } from './reporting/usage-report.controller';
import { Statement } from './reporting/statement';
import { StatementController } from './reporting/statement.controller';

   
                          
  
                                                                                         
                                                                                  
                                                                                
  
                                                                                         
                                                                                 
   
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
        MeterController,
        GenerateController,
        UsageEventsController,
        UsageReportController,
        StatementController,
        PlansController,
        CheckoutController,
        SubscriptionController,
        WebhookController,
        OperatorController,
      ],
      providers: [
        { provide: SERVICE_CONFIGURATION, useValue: config },
        { provide: CLOCK, useValue: SYSTEM_CLOCK },
        {
          provide: DatabaseClient,
          inject: [SERVICE_CONFIGURATION],
          useFactory: (validated: ServiceConfiguration) =>
            new DatabaseClient({
              url: validated.databaseUrl.value(),
              maxConnections: validated.databasePoolMax,
              statementTimeoutMs: validated.databaseStatementTimeoutMs,
            }),
        },
        {
          provide: PasswordHasher,
          inject: [SERVICE_CONFIGURATION],
          useFactory: (validated: ServiceConfiguration) =>
            new PasswordHasher({
              memoryKib: validated.argon2MemoryKib,
              iterations: validated.argon2Iterations,
              parallelism: validated.argon2Parallelism,
            }),
        },
        {
          provide: TenantCreator,
          inject: [DatabaseClient],
          useFactory: (database: DatabaseClient) => new TenantCreator(database),
        },
        {
          provide: ReadLayer,
          inject: [DatabaseClient],
          useFactory: (database: DatabaseClient) => new ReadLayer(database),
        },
        {
          provide: AccessTokenService,
          inject: [SERVICE_CONFIGURATION, CLOCK],
          useFactory: (validated: ServiceConfiguration, clock: Clock) =>
            new AccessTokenService(
              validated.jwtSecret.value(),
              validated.sessionTtlHours * 60 * 60,
              clock,
            ),
        },
        {
          provide: RegistrationService,
          inject: [DatabaseClient, TenantCreator, PasswordHasher, AccessTokenService, CLOCK],
          useFactory: (
            database: DatabaseClient,
            tenants: TenantCreator,
            hasher: PasswordHasher,
            tokens: AccessTokenService,
            clock: Clock,
          ) => new RegistrationService(database, tenants, hasher, tokens, clock),
        },
        {
          provide: TenantStateReader,
          inject: [DatabaseClient, ReadLayer],
          useFactory: (database: DatabaseClient, reads: ReadLayer) =>
            new TenantStateReader(database, reads),
        },
        {
          provide: CurrentPrincipalQuery,
          inject: [ReadLayer, TenantStateReader],
          useFactory: (reads: ReadLayer, states: TenantStateReader) =>
            new CurrentPrincipalQuery(reads, states),
        },
        {
          provide: LoginService,
          inject: [DatabaseClient, TenantStateReader, PasswordHasher, AccessTokenService],
          useFactory: (
            database: DatabaseClient,
            states: TenantStateReader,
            hasher: PasswordHasher,
            tokens: AccessTokenService,
          ) => new LoginService(database, states, hasher, tokens),
        },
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
          provide: UsageReport,
          inject: [ReadLayer, UsageLedger, PlanCatalogue],
          useFactory: (reads: ReadLayer, ledger: UsageLedger, catalogue: PlanCatalogue) =>
            new UsageReport(reads, ledger, catalogue),
        },
        {
          provide: Statement,
          inject: [ReadLayer, PlanCatalogue],
          useFactory: (reads: ReadLayer, catalogue: PlanCatalogue) =>
            new Statement(reads, catalogue),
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
          ],
          useFactory: (
            ledger: UsageLedger,
            reads: ReadLayer,
            catalogue: PlanCatalogue,
            clock: Clock,
            validated: ServiceConfiguration,
            database: DatabaseClient,
          ) =>
            new QuotaService(
              ledger,
              reads,
              catalogue,
              clock,
              validated.maxOutputTokens ?? DEFAULT_OUTPUT_TOKEN_BUDGET,
              database,
            ),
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
          ],
          useFactory: (
            ledger: UsageLedger,
            quota: QuotaService,
            catalogue: PlanCatalogue,
            reads: ReadLayer,
            database: DatabaseClient,
            alerts: QuotaAlertStore,
          ) => new MeteringCommand(ledger, quota, catalogue, reads, database, alerts),
        },
        {
          provide: AiConcurrency,
          inject: [SERVICE_CONFIGURATION],
          useFactory: (validated: ServiceConfiguration) =>
            new AiConcurrency(validated.aiMaxConcurrencyPerTenant),
        },
        {
          provide: ProviderAdapter,
          inject: [SERVICE_CONFIGURATION],
          useFactory: (validated: ServiceConfiguration) =>
            new ProviderAdapter(validated, (section, surface) => {
              const outcome = normaliseUsage(section, surface);
              return outcome.accepted ? outcome.report : null;
            }),
        },
        {
          provide: GenerateAction,
          inject: [MeteringCommand, ProviderAdapter, AiConcurrency, SERVICE_CONFIGURATION],
          useFactory: (
            metering: MeteringCommand,
            provider: ProviderAdapter,
            concurrency: AiConcurrency,
            validated: ServiceConfiguration,
          ) => new GenerateAction(metering, provider, concurrency, validated),
        },
        {
          provide: PaymentAdapter,
          inject: [SERVICE_CONFIGURATION],
          useFactory: (validated: ServiceConfiguration) => new PaymentAdapter(validated),
        },
        {
          provide: ProviderCustomerBinder,
          inject: [DatabaseClient, ReadLayer],
          useFactory: (database: DatabaseClient, reads: ReadLayer) =>
            new ProviderCustomerBinder(database, reads),
        },
        {
          provide: CheckoutAction,
          inject: [PlanCatalogue, PaymentAdapter, SERVICE_CONFIGURATION, ProviderCustomerBinder],
          useFactory: (
            catalogue: PlanCatalogue,
            provider: PaymentAdapter,
            validated: ServiceConfiguration,
            bindings: ProviderCustomerBinder,
          ) => new CheckoutAction(catalogue, provider, validated, bindings),
        },
        {
          provide: SignatureVerifier,
          inject: [SERVICE_CONFIGURATION, CLOCK],
          useFactory: (validated: ServiceConfiguration, clock: Clock) =>
            new SignatureVerifier(
              validated.stripeWebhookSecret.value(),
              validated.stripeWebhookToleranceSeconds,
              clock,
            ),
        },
        {
          provide: ProviderEventReceipts,
          inject: [CLOCK],
          useFactory: (clock: Clock) => new ProviderEventReceipts(clock),
        },
        {
          provide: ProviderEventEffects,
          inject: [SERVICE_CONFIGURATION, CLOCK, ReadLayer],
          useFactory: (validated: ServiceConfiguration, clock: Clock, reads: ReadLayer) =>
            new ProviderEventEffects(validated, clock, reads),
        },
        {
          provide: ProviderEventAction,
          inject: [DatabaseClient, ProviderEventReceipts, ProviderEventEffects],
          useFactory: (
            database: DatabaseClient,
            receipts: ProviderEventReceipts,
            effects: ProviderEventEffects,
          ) => new ProviderEventAction(database, receipts, effects),
        },
        {
          provide: SubscriptionRead,
          inject: [ReadLayer],
          useFactory: (reads: ReadLayer) => new SubscriptionRead(reads),
        },
        {
          provide: JobRecords,
          inject: [DatabaseClient],
          useFactory: (database: DatabaseClient) => new JobRecords(database),
        },
        {
          provide: PostgresJobLock,
          inject: [DatabaseClient],
          useFactory: (database: DatabaseClient) => new PostgresJobLock(database),
        },
        {
          provide: JobRunner,
          inject: [JobRecords, PostgresJobLock],
          useFactory: (records: JobRecords, lock: PostgresJobLock) =>
            new JobRunner(records, lock, {
              maxAttempts: JOB_MAX_ATTEMPTS,
              backoffBaseMs: JOB_BACKOFF_BASE_MS,
              backoffCeilingMs: JOB_BACKOFF_CEILING_MS,
              wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
            }),
        },
        {
          provide: RollupStore,
          inject: [DatabaseClient],
          useFactory: (database: DatabaseClient) => new RollupStore(database),
        },
        {
          provide: OperatorListing,
          inject: [DatabaseClient, ReadLayer],
          useFactory: (database: DatabaseClient, reads: ReadLayer) =>
            new OperatorListing(database, reads),
        },
        {
          provide: JOB_DEFINITIONS,
          inject: [ReadLayer, UsageLedger, RollupStore, ReconciliationStore, PaymentAdapter],
          useFactory: (
            reads: ReadLayer,
            ledger: UsageLedger,
            store: RollupStore,
            reconciliation: ReconciliationStore,
            payments: PaymentAdapter,
          ) => jobDefinitions(reads, ledger, store, reconciliation, payments),
        },
        {
          provide: ReconciliationStore,
          inject: [DatabaseClient, ReadLayer],
          useFactory: (database: DatabaseClient, reads: ReadLayer) =>
            new ReconciliationStore(database, reads),
        },
        {
          provide: JobScheduler,
          inject: [JobRunner, JOB_DEFINITIONS],
          useFactory: (runner: JobRunner, definitions: readonly JobDefinition[]) => {
            const scheduler = new JobScheduler(runner, {
              tickMs: DEFAULT_TICK_MS,
              wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
              report: (event, detail) => writeLog('info', event, detail),
            });
            for (const definition of definitions) {
              scheduler.register(definition);
            }
            return scheduler;
          },
        },
        {
          provide: APP_GUARD,
          useClass: AuthenticationGuard,
        },
        RequestIdMiddleware,
        ErrorContractFilter,
        { provide: APP_FILTER, useExisting: ErrorContractFilter },
      ],
    };
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
