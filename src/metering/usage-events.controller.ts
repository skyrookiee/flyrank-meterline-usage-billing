import { Controller, Get, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { principalOf } from '../identity/principal';
import type { UsageEventPage } from './usage-listing';
import { UsageListing } from './usage-listing';

   
                                 
  
                                                                                       
                                                                               
   
@Controller('v1/usage')
export class UsageEventsController {
  constructor(private readonly listing: UsageListing) {}

  @Get('events')
  async events(
    @Req() request: Request,
    @Query() query: Record<string, unknown>,
  ): Promise<UsageEventPage> {
    return this.listing.page(principalOf(request).tenantId, {
      limit: query['limit'],
      cursor: query['cursor'],
    });
  }
}
