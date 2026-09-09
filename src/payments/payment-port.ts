   
                             
  
                                                                                     
                                                                                               
                                                                                        
                          
  
                                                                                              
                                                                                
   

   
                                                    
  
                                                                                     
                                                       
   
export const PAYMENT_PROVIDER = 'PAYMENT_PROVIDER';

export interface CheckoutSessionRequest {
  readonly tenantId: string;
  readonly planCode: string;
                                                 
  readonly priceId: string;
                                                             
  readonly successUrl: string;
                                                                 
  readonly cancelUrl: string;
  readonly idempotencyKey: string;
  readonly metadata: Readonly<Record<string, string>>;
}

export interface CheckoutSession {
                                                   
  readonly sessionId: string;
  readonly url: string;
                                                                                      
  readonly customerId: string | null;
}

export interface PortalRequest {
  readonly tenantId: string;
                                                    
  readonly customerId: string;
                                                                   
  readonly returnUrl: string;
}

export interface PortalSession {
                                                   
  readonly sessionId: string;
  readonly url: string;
}

                                               
export interface ProviderSubscription {
                                                        
  readonly subscriptionId: string;
                                                    
  readonly customerId: string;
  readonly planCode: string;
                                                              
  readonly status: string;
  readonly periodStart: string | null;
  readonly periodEnd: string | null;
  readonly cancelled: boolean;
}

   
                
  
                                                                                          
                                                                                   
                                                                                    
                                                                                   
   
export interface PaymentProviderPort {
  createCheckoutSession(request: CheckoutSessionRequest): Promise<CheckoutSession>;
                                                                                       
  readSubscription(subscriptionId: string): Promise<ProviderSubscription | null>;
  listSubscriptions(): Promise<readonly ProviderSubscription[]>;
  createPortalSession(request: PortalRequest): Promise<PortalSession>;
  cancelSubscriptionAtPeriodEnd(subscriptionId: string): Promise<ProviderSubscription>;
}
