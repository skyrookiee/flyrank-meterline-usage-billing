import { Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Described } from '../http/describe';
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

                                                           
  @Described({
    summary: 'The mirror of the provider view of the subscription',
    description: 'It is a mirror: only a verified event changes it.',
    tags: ['billing'],
    security: true,
    responses: { '200': 'The subscription.', '404': 'There is no subscription.' },
  })
  @Get('subscription')
  async read(@Req() request: Request): Promise<unknown> {
    return this.subscription.read(principalOf(request).tenantId);
  }

                                                                  
  @Described({
    summary: 'Opens the provider own billing portal',
    description: 'The customer manages the card, the plan and the invoices there.',
    tags: ['billing'],
    security: true,
    responses: { '200': 'Where to go.', '400': 'The subscription has no provider identifier.' },
  })
  @Post('portal')
  @HttpCode(HttpStatus.OK)
  async portal(@Req() request: Request): Promise<PortalAnswer> {
    return this.billing.portal(principalOf(request).tenantId);
  }

  @Described({
    summary: 'Ends the subscription with its period',
    description:
      'The entitlement does not end at once: the customer has paid for the period, and the provider event says when it ends.',
    tags: ['billing'],
    security: true,
    responses: {
      '200': 'The cancellation.',
      '400': 'The provider has issued no identifier for the subscription.',
    },
  })
  @Post('subscription/cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(@Req() request: Request): Promise<CancellationAnswer> {
    return this.billing.cancel(principalOf(request).tenantId);
  }
}
