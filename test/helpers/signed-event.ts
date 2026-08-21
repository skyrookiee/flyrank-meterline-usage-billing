import { createHmac } from 'node:crypto';

   
                                           
  
                                                                                              
                                                                                           
                                                                                                
   

export const WEBHOOK_SECRET = 'meterline-test-webhook-secret-value-0001';

export function signEvent(secret: string, timestamp: number, body: string): string {
  const digest = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');

  return `t=${timestamp},v1=${digest}`;
}

                                                           
export function aWrongDigest(): string {
  return '0'.repeat(64);
}
