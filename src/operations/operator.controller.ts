import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ServiceError } from '../errors/service-error';
import { OwnerRoleGuard } from '../identity/owner-role.guard';
import { principalOf } from '../identity/principal';
import { pageSizeOf } from '../http/page-size';
import type { JobDefinition } from '../jobs/registry';
import { JOB_DEFINITIONS } from '../jobs/registry';
import { JobRunner } from '../jobs/job-runner';
import { OperatorListing } from './operator-listing';
import type { AlertItem, JobRunItem, ReconciliationIssueItem } from './operator-listing';

   
                         
  
                                                                                                 
                                                                                                  
                                        
  
                                                                                                
                                                                                         
   
@Controller('v1')
@UseGuards(OwnerRoleGuard)
export class OperatorController {
  constructor(
    private readonly listing: OperatorListing,
    private readonly runner: JobRunner,
    @Inject(JOB_DEFINITIONS) private readonly definitions: readonly JobDefinition[],
  ) {}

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

     
                                  
    
                                                                                                
                                                                                               
                                                         
     
  @Post('jobs/:name/run')
  @HttpCode(HttpStatus.ACCEPTED)
  async run(
    @Param('name') name: string,
  ): Promise<{ readonly runId: string; readonly jobName: string }> {
    const definition = this.definitions.find((entry) => entry.job.name === name);
    if (definition === undefined) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [{ field: 'name', reason: `The service knows no job called '${name}'.` }],
      });
    }

    const runId = await this.runner.start(definition.job);
    return { runId, jobName: definition.job.name };
  }
}
