import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { principalOf } from '../identity/principal';
import type { SubscriptionBody } from './subscription-read';
import { SubscriptionRead } from './subscription-read';

   
                                 
  
                                                                                             
                                                                                             
                                                                                              
                            
  
                                                                                                
                                                              
   
@Controller('v1/billing')
export class SubscriptionController {
  constructor(private readonly subscription: SubscriptionRead) {}

  @Get('subscription')
  async current(@Req() request: Request): Promise<SubscriptionBody> {
    return this.subscription.read(principalOf(request).tenantId);
  }
}
