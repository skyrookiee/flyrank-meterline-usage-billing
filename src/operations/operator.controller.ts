import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { OwnerRoleGuard } from '../identity/owner-role.guard';
import { principalOf } from '../identity/principal';
import { pageSizeOf } from '../http/page-size';
import { OperatorListing } from './operator-listing';
import type { AlertItem, JobRunItem, ReconciliationIssueItem } from './operator-listing';

   
                         
  
                                                                                                 
                                                                                                  
                                        
  
                                                                                                
                                                                                         
   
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

                                                              
  @Get('reconciliation')
  async reconciliation(
    @Req() request: Request,
    @Query() query: Record<string, unknown>,
  ): Promise<{ readonly items: readonly ReconciliationIssueItem[] }> {
    return {
      items: await this.listing.issues(principalOf(request).tenantId, pageSizeOf(query['limit'])),
    };
  }

                                                                             
  @Get('alerts')
  async alerts(
    @Req() request: Request,
    @Query() query: Record<string, unknown>,
  ): Promise<{ readonly items: readonly AlertItem[] }> {
    return {
      items: await this.listing.alerts(principalOf(request).tenantId, pageSizeOf(query['limit'])),
    };
  }
}
