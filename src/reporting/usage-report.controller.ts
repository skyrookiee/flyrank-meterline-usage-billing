import { Controller, Get, Inject, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CLOCK } from '../clock';
import type { Clock } from '../clock';
import { principalOf } from '../identity/principal';
import type { UsageReportBody } from './usage-report';
import { UsageReport } from './usage-report';

   
                          
  
                                                                                        
                                                                               
  
                                                                                              
                                                                            
   
@Controller('v1/usage')
export class UsageReportController {
  constructor(
    private readonly report: UsageReport,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async usage(
    @Req() request: Request,
    @Query() query: Record<string, unknown>,
  ): Promise<UsageReportBody & { readonly generatedAt: string }> {
    const body = await this.report.report(principalOf(request).tenantId, {
      period: query['period'],
    });
    return { ...body, generatedAt: this.clock.now().toISOString() };
  }
}
