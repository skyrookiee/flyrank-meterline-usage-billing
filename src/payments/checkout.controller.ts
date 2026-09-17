import { Body, Controller, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Described } from '../http/describe';
import { currentRequestContext } from '../http/request-context';
import { principalOf } from '../identity/principal';
import type { CheckoutAnswer } from './checkout-action';
import { CheckoutAction } from './checkout-action';

   
                      
  
                                                                                                
                                                                                                 
                                                                 
  
                                                                                                 
                                                  
   
@Controller('v1/billing')
export class CheckoutController {
  constructor(private readonly checkout: CheckoutAction) {}

  @Described({
    summary: 'Opens a checkout session',
    description:
      'The caller must name the checkout by a key. A retry answers with the session that was already opened, and a key that was used for a different request is refused.',
    tags: ['billing'],
    security: true,
    body: { required: true, description: 'The plan to buy.' },
    responses: {
      '201': 'The session and where to pay.',
      '400': 'The key is missing or the plan cannot be bought.',
    },
  })
  @Post('checkout')
  async create(@Req() request: Request, @Body() body: unknown): Promise<CheckoutAnswer> {
    const context = currentRequestContext();

    return this.checkout.checkout(
      principalOf(request).tenantId,
      body,
      context?.idempotencyKey,
      context?.fingerprint,
    );
  }
}
