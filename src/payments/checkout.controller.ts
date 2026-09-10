import { Body, Controller, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { currentRequestContext } from '../http/request-context';
import { principalOf } from '../identity/principal';
import type { CheckoutAnswer } from './checkout-action';
import { CheckoutAction } from './checkout-action';

   
                      
  
                                                                                                
                                                                                                 
                                                                 
  
                                                                                                 
                                                  
   
@Controller('v1/billing')
export class CheckoutController {
  constructor(private readonly checkout: CheckoutAction) {}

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
