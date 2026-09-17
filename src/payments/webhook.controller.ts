import { Controller, HttpCode, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { Described } from '../http/describe';
import type { Request } from 'express';
import { ServiceError } from '../errors/service-error';
import { writeLog } from '../logging/logger';
import type { ProviderEventAnswer } from './provider-event-action';
import { ProviderEventAction } from './provider-event-action';
import { SignatureVerifier } from './signature-verifier';

   
                            
  
                                                                                                
                                                                                             
                                                                                                
                                                                                            
  
                                                                                            
                                                                                             
                                
   

export type { ProviderEventAnswer } from './provider-event-action';

@Controller('v1/webhooks')
export class WebhookController {
  constructor(
    private readonly verifier: SignatureVerifier,
    private readonly action: ProviderEventAction,
  ) {}

  @Described({
    summary: 'The signed provider event',
    description:
      'The signature is checked over the raw bytes, the receipt is written before the effect runs, and an event that is older than the last one applied changes nothing.',
    tags: ['billing'],
    security: false,
    body: { required: true, description: 'The event the provider signed.' },
    responses: { '200': 'What was done with it.', '400': 'The signature could not be verified.' },
  })
  @Post('stripe')
  @HttpCode(200)
  async receive(@Req() request: RawBodyRequest<Request>): Promise<ProviderEventAnswer> {
    const rawBody = request.rawBody ?? Buffer.alloc(0);
    const verdict = this.verifier.verify(signatureHeaderOf(request), rawBody);

    if (!verdict.accepted) {
      writeLog('warn', 'payment.webhook', { outcome: 'refused', reason: verdict.reason });
      throw new ServiceError('INVALID_SIGNATURE', 'The event signature could not be verified.', {
        reason: verdict.reason,
      });
    }

    const answer = await this.action.receive(rawBody);
    writeLog('info', 'payment.webhook', {
      outcome: answer.outcome,
      eventId: answer.eventId,
      duplicate: answer.duplicate,
    });

    return answer;
  }
}

   
                                            
  
                                                                                              
                                        
   
function signatureHeaderOf(request: Request): string | undefined {
  const header = request.headers['stripe-signature'];

  return typeof header === 'string' ? header : undefined;
}
