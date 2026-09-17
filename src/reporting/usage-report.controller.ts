import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Described } from '../http/describe';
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

  @Described({
    summary: 'The period usage, the allowances and the money',
    description:
      'The figures are exact integers of nano-USD, and the dollar strings are rounded once, at the end.',
    tags: ['reporting'],
    security: true,
    parameters: [
      {
        name: 'period',
        in: 'query',
        required: false,
        description: 'The period: absent, `current`, or the start of a period.',
      },
    ],
    responses: { '200': 'The report.', '404': 'The period is not one the tenant holds.' },
  })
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

  @Described({
    summary: 'The usage report, as a page',
    description:
      'The same figures as the JSON, drawn for a person: the allowances, the money, and the month by day.',
    tags: ['reporting'],
    security: true,
    parameters: [
      {
        name: 'period',
        in: 'query',
        required: false,
        description: 'The period: absent, `current`, or the start of a period.',
      },
    ],
    responses: { '200': 'The page.', '401': 'There is no usable credential.' },
  })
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

  @Described({
    summary: 'The usage report, as a file',
    description:
      'The same figures as the page, drawn on A4 and served with a digest, so that a client which holds the document is not made to fetch it again.',
    tags: ['reporting'],
    security: true,
    parameters: [
      {
        name: 'period',
        in: 'query',
        required: false,
        description: 'The period: absent, `current`, or the start of a period.',
      },
    ],
    responses: {
      '200': 'The document.',
      '304': 'The client already holds this document.',
      '401': 'There is no usable credential.',
    },
  })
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
