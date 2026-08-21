import { ServiceError } from '../errors/service-error';

   
                                   
  
                                                                                              
                                                                                               
                                                                                             
                  
  
                                                                                     
   

                                             
export type PaymentCause = 'timeout' | 'unreachable' | 'rejected' | 'unusable';

export interface PaymentFault {
                                                          
  readonly cause: PaymentCause;
                                                    
  readonly reason: string;
                                                                    
  readonly field?: string;
}

const PROVIDER_MESSAGE = 'The payment provider could not complete the request.';

   
                                        
  
                                                                                           
                                                                                          
                                                                                       
                                                                   
   
export function paymentFailure(fault: PaymentFault): ServiceError {
  if (fault.field === undefined) {
    return new ServiceError('PAYMENT_PROVIDER_ERROR', PROVIDER_MESSAGE);
  }
  return new ServiceError('PAYMENT_PROVIDER_ERROR', PROVIDER_MESSAGE, {
    fields: [{ field: fault.field, reason: fault.reason }],
  });
}

   
                                             
  
                                                                                             
                                              
   
export function requestRefusal(field: string, reason: string): ServiceError {
  return new ServiceError('VALIDATION_ERROR', 'The payment request failed validation.', {
    fields: [{ field, reason }],
  });
}
