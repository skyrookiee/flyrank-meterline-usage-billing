   
                                                      
  
                                                                                     
                                                                                             
                              
   

import type { Provider } from '@nestjs/common';
import { AiConcurrency } from './ai/concurrency';
import { GenerateAction } from './ai/generate-action';
import { aiProvider } from './ai/provider-factory';
import { AI_PROVIDER } from './ai/provider-port';
import type { AiProviderPort } from './ai/provider-port';
import { ProviderAdapter } from './ai/provider-adapter';
import { normaliseUsage } from './ai/usage-normaliser';
import { CLOCK } from './clock';
import type { Clock } from './clock';
import type { ServiceConfiguration } from './config/configuration';
import { SERVICE_CONFIGURATION } from './config/configuration';
import { PlanCatalogue } from './costing/plan-catalogue';
import { DatabaseClient } from './database/database-client';
import { ReadLayer } from './database/read-layer';
import { MeteringCommand } from './metering/metering-command';
import { PAYMENT_PROVIDER } from './payments/payment-port';
import type { PaymentProviderPort } from './payments/payment-port';
import { paymentProvider } from './payments/provider-factory';
import { CheckoutAction } from './payments/checkout-action';
import { ProviderCustomerBinder } from './payments/provider-customer';
import { CheckoutStore } from './payments/checkout-store';
import { BillingAction } from './payments/billing-action';
import { ProviderEventAction } from './payments/provider-event-action';
import { ProviderEventEffects } from './payments/provider-event-effects';
import { SubscriptionStore } from './payments/provider-event-subscription';
import { ProviderEventReceipts } from './payments/provider-event-receipt';
import { SignatureVerifier } from './payments/signature-verifier';
import { SubscriptionRead } from './payments/subscription-read';

   
                                   
  
                                                       
   
export function providers(): Provider[] {
  return [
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
      provide: AI_PROVIDER,
      inject: [SERVICE_CONFIGURATION],
      useFactory: (validated: ServiceConfiguration) => aiProvider(validated),
    },
    {
      provide: GenerateAction,
      inject: [MeteringCommand, AI_PROVIDER, AiConcurrency, SERVICE_CONFIGURATION],
      useFactory: (
        metering: MeteringCommand,
        provider: AiProviderPort,
        concurrency: AiConcurrency,
        validated: ServiceConfiguration,
      ) => new GenerateAction(metering, provider, concurrency, validated),
    },
    {
      provide: PAYMENT_PROVIDER,
      inject: [SERVICE_CONFIGURATION],
      useFactory: (validated: ServiceConfiguration) => paymentProvider(validated),
    },
    {
      provide: ProviderCustomerBinder,
      inject: [DatabaseClient, ReadLayer],
      useFactory: (database: DatabaseClient, reads: ReadLayer) =>
        new ProviderCustomerBinder(database, reads),
    },
    {
      provide: CheckoutStore,
      inject: [DatabaseClient, ReadLayer],
      useFactory: (database: DatabaseClient, reads: ReadLayer) =>
        new CheckoutStore(database, reads),
    },
    {
      provide: CheckoutAction,
      inject: [
        PlanCatalogue,
        PAYMENT_PROVIDER,
        SERVICE_CONFIGURATION,
        ProviderCustomerBinder,
        CheckoutStore,
      ],
      useFactory: (
        catalogue: PlanCatalogue,
        provider: PaymentProviderPort,
        validated: ServiceConfiguration,
        bindings: ProviderCustomerBinder,
        sessions: CheckoutStore,
      ) => new CheckoutAction(catalogue, provider, validated, bindings, sessions),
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
      inject: [CLOCK, DatabaseClient],
      useFactory: (clock: Clock, database: DatabaseClient) =>
        new ProviderEventReceipts(clock, database),
    },
    {
      provide: SubscriptionStore,
      inject: [SERVICE_CONFIGURATION, CLOCK, ReadLayer],
      useFactory: (validated: ServiceConfiguration, clock: Clock, reads: ReadLayer) =>
        new SubscriptionStore(validated, clock, reads),
    },
    {
      provide: ProviderEventEffects,
      inject: [CLOCK, SubscriptionStore],
      useFactory: (clock: Clock, store: SubscriptionStore) =>
        new ProviderEventEffects(clock, store),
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
      provide: BillingAction,
      inject: [PAYMENT_PROVIDER, ReadLayer, SERVICE_CONFIGURATION],
      useFactory: (
        provider: PaymentProviderPort,
        reads: ReadLayer,
        validated: ServiceConfiguration,
      ) => new BillingAction(provider, reads, `${validated.publicBaseUrl}/billing`),
    },
  ];
}
