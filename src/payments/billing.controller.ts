import { Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { principalOf } from '../identity/principal';
import { BillingAction } from './billing-action';
import type { CancellationAnswer, PortalAnswer } from './billing-action';
import { SubscriptionRead } from './subscription-read';

   
                      
  
                                                                                    
                                                                                       
                                                                              
   
@Controller('v1/billing')
export class BillingController {
  constructor(
    private readonly subscription: SubscriptionRead,
    private readonly billing: BillingAction,
  ) {}

                                                           
  @Get('subscription')
  async read(@Req() request: Request): Promise<unknown> {
    return this.subscription.read(principalOf(request).tenantId);
  }

                                                                  
  @Post('portal')
  @HttpCode(HttpStatus.OK)
  async portal(@Req() request: Request): Promise<PortalAnswer> {
    return this.billing.portal(principalOf(request).tenantId);
  }

  @Post('subscription/cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(@Req() request: Request): Promise<CancellationAnswer> {
    return this.billing.cancel(principalOf(request).tenantId);
  }
}
