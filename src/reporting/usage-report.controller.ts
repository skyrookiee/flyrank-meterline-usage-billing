import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { CLOCK } from '../clock';
import type { Clock } from '../clock';
import { answerWithDocument } from '../documents/respond';
import { principalOf } from '../identity/principal';
import type { UsageReportBody } from './usage-report';
import { UsageReport } from './usage-report';
import { usageReportHtml } from './usage-report-html';
import { usageReportPdf } from './usage-report-pdf';

   
                           
  
                                                                                     
                                                                               
  
                                                                                         
                                                                                      
                                                                           
   
@Controller('v1')
export class UsageReportController {
  constructor(
    private readonly report: UsageReport,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get('usage')
  async usage(
    @Req() request: Request,
    @Query() query: Record<string, unknown>,
  ): Promise<UsageReportBody & { readonly generatedAt: string }> {
    const body = await this.report.report(principalOf(request).tenantId, {
      period: query['period'],
    });
    return { ...body, generatedAt: this.clock.now().toISOString() };
  }

  @Get('usage.html')
  async page(
    @Req() request: Request,
    @Res() response: Response,
    @Query() query: Record<string, unknown>,
  ): Promise<void> {
    const view = await this.report.view(
      principalOf(request).tenantId,
      { period: query['period'] },
      this.clock.now(),
    );

    answerWithDocument(request, response, {
      body: usageReportHtml(view),
      contentType: 'text/html; charset=utf-8',
    });
  }

  @Get('usage.pdf')
  async file(
    @Req() request: Request,
    @Res() response: Response,
    @Query() query: Record<string, unknown>,
  ): Promise<void> {
    const view = await this.report.view(
      principalOf(request).tenantId,
      { period: query['period'] },
      this.clock.now(),
    );

    answerWithDocument(request, response, {
      body: await usageReportPdf(view),
      contentType: 'application/pdf',
      fileName: `usage-report-${view.period.code}.pdf`,
    });
  }
}
