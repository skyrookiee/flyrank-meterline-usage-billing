import { Controller, HttpCode, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { ServiceError } from '../errors/service-error';
import { writeLog } from '../logging/logger';
import { SignatureVerifier } from './signature-verifier';

   
                            
  
                                                                                                
                                                                                             
                                                                                                
                                                                                            
  
                                                                                           
                                                                                               
             
   

export interface ProviderEventAnswer {
  readonly received: boolean;
                                                 
  readonly eventId: string;
  readonly outcome: 'ignored';
  readonly duplicate: boolean;
}

@Controller('v1/webhooks')
export class WebhookController {
  constructor(private readonly verifier: SignatureVerifier) {}

  @Post('stripe')
  @HttpCode(200)
  receive(@Req() request: RawBodyRequest<Request>): ProviderEventAnswer {
    const rawBody = request.rawBody ?? Buffer.alloc(0);
    const verdict = this.verifier.verify(signatureHeaderOf(request), rawBody);

    if (!verdict.accepted) {
      writeLog('warn', 'payment.webhook', { outcome: 'refused', reason: verdict.reason });
      throw new ServiceError('INVALID_SIGNATURE', 'The event signature could not be verified.', {
        reason: verdict.reason,
      });
    }

    const event = readEvent(rawBody);
    writeLog('info', 'payment.webhook', { outcome: 'accepted', eventId: event.id });

    return { received: true, eventId: event.id, outcome: 'ignored', duplicate: false };
  }
}

   
                                            
  
                                                                                              
                                        
   
function signatureHeaderOf(request: Request): string | undefined {
  const header = request.headers['stripe-signature'];

  return typeof header === 'string' ? header : undefined;
}

   
                                                     
  
                                                                                           
                                                                                            
                                                   
   
function readEvent(rawBody: Buffer): { readonly id: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'body', reason: 'The body is not a JSON document.' }],
    });
  }

  const id = (parsed as { readonly id?: unknown } | null)?.id;
  if (typeof id !== 'string' || id === '') {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'id', reason: 'The event identifier is required.' }],
    });
  }

  return { id };
}
