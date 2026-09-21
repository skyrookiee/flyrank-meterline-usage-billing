   
                                             
  
                                                                                    
                                                                                  
                                                                                    
                 
  
                                                                               
                                                                                  
                                
   

import type { ServiceConfiguration } from '../config/configuration';
import { InProcessPaymentAdapter } from './in-process-adapter';
import { PaymentAdapter } from './payment-adapter';
import type { PaymentProviderPort } from './payment-port';
import { StripeAdapter } from './stripe-adapter';
import { StripeClient } from './stripe-client';

export function paymentProvider(configuration: ServiceConfiguration): PaymentProviderPort {
  if (configuration.paymentProvider === 'mock') {
    return new InProcessPaymentAdapter();
  }

  if (configuration.paymentProvider === 'standin') {
    return new PaymentAdapter(configuration);
  }

  return new StripeAdapter(
    new StripeClient({
      baseUrl: configuration.stripeApiBase.replace(/\/+$/, ''),
      secretKey: configuration.stripeSecretKey.value(),
      apiVersion: configuration.stripeApiVersion,
      timeoutMs: configuration.paymentTimeoutMs,
    }),
  );
}
