import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { principalOf } from '../identity/principal';
import type { UsageEventItem, UsageEventPage } from './usage-listing';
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

     
                                  
    
                                                                                             
                                                                                               
                                                           
     
  @Get('events/:eventId')
  async event(@Req() request: Request, @Param('eventId') eventId: string): Promise<UsageEventItem> {
    return this.listing.one(principalOf(request).tenantId, eventId);
  }
}
