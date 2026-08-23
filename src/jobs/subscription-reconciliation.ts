import type { PaymentProviderPort, ProviderSubscription } from '../payments/payment-port';
import type { Job } from './job-runner';
import { compareViews, viewOfLocal, viewOfProvider } from './reconciliation';
import type { MirrorSubscription, ReconciliationStore } from './reconciliation-store';

   
                          
  
                                                                                                   
                                                                                                
                                                                                               
                                                                                             
                                     
  
                                                                                                 
                                                                                               
                                                                                           
                                                                               
   

export const RECONCILIATION_EVERY_MS = 24 * 60 * 60 * 1000;

export class SubscriptionReconciliationJob implements Job {
  readonly name = 'subscription-reconciliation';

  constructor(
    private readonly payments: PaymentProviderPort,
    private readonly store: ReconciliationStore,
  ) {}

     
                                                                            
    
                                                                                                
                                                                                               
                
     
  async body(): Promise<void> {
    const subscriptions = await this.payments.listSubscriptions();
    const mirror = await this.store.mirror();

    for (const subscription of subscriptions) {
      const local = resolve(subscription, mirror);

      if (local === undefined) {
        await this.store.recordUnresolved(subscription.subscriptionId);
        continue;
      }

      const drift = compareViews(viewOfLocal(local), viewOfProvider(subscription));
      if (drift === null) {
        continue;
      }

      await this.store.recordDrift(local, drift);
    }
  }
}

   
                                                                 
  
                                                                                                 
                                                                                           
                                                                                               
                                                   
   
export function resolve(
  subscription: ProviderSubscription,
  mirror: readonly MirrorSubscription[],
): MirrorSubscription | undefined {
  const bySubscription = mirror.find(
    (row) => row.providerSubscriptionId === subscription.subscriptionId,
  );
  if (bySubscription !== undefined) {
    return bySubscription;
  }

  const byCustomer = mirror.filter((row) => row.providerCustomerId === subscription.customerId);
  return byCustomer.length === 1 ? byCustomer[0] : undefined;
}
