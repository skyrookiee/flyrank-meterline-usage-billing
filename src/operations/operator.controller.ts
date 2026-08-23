import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { OwnerRoleGuard } from '../identity/owner-role.guard';
import { pageSizeOf } from '../http/page-size';
import { OperatorListing } from './operator-listing';
import type { JobRunItem } from './operator-listing';

   
                         
  
                                                                                                 
                                                                                                  
                                        
  
                                                                                                
                                                                                         
   
@Controller('v1')
@UseGuards(OwnerRoleGuard)
export class OperatorController {
  constructor(private readonly listing: OperatorListing) {}

  @Get('jobs')
  async jobs(
    @Query() query: Record<string, unknown>,
  ): Promise<{ readonly items: readonly JobRunItem[] }> {
    return { items: await this.listing.jobRuns(pageSizeOf(query['limit'])) };
  }
}
