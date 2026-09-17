import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Described } from '../http/describe';
import { CLOCK } from '../clock';
import type { Clock } from '../clock';
import { answerWithDocument } from '../documents/respond';
import { principalOf } from '../identity/principal';
import type { StatementBody } from './statement';
import { Statement } from './statement';
import { statementCsv, statementFileName } from './statement-csv';
import { statementHtml } from './statement-html';
import { statementPdf } from './statement-pdf';
import { statementView } from './statement-view';

   
                        
  
                                                                                        
                                                                               
  
                                                                                       
                                                                                   
                                                                                      
                                                                                      
                      
   
@Controller('v1')
export class StatementController {
  constructor(
    private readonly statement: Statement,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Described({
    summary: 'The line-by-line bill for a period',
    description:
      'The lines are read a page at a time, and the totals are the sums of the whole period rather than of the page.',
    tags: ['reporting'],
    security: true,
    parameters: [
      { name: 'period', in: 'query', required: false, description: 'The period to bill.' },
      { name: 'dimension', in: 'query', required: false, description: 'One dimension only.' },
      {
        name: 'limit',
        in: 'query',
        required: false,
        description: 'How many lines the page holds.',
      },
      {
        name: 'cursor',
        in: 'query',
        required: false,
        description: 'The cursor of the page that follows.',
      },
    ],
    responses: {
      '200': 'One page of the statement.',
      '404': 'The period is not one the tenant holds.',
    },
  })
  @Get('statements')
  async current(
    @Req() request: Request,
    @Query() query: Record<string, unknown>,
  ): Promise<StatementBody> {
    const body = await this.statement.forTenant(principalOf(request).tenantId, {
      period: query['period'],
      dimension: query['dimension'],
      limit: query['limit'],
      cursor: query['cursor'],
    });
    return { ...body, generatedAt: this.clock.now().toISOString() };
  }

  @Described({
    summary: 'The statement, as a page',
    description:
      'The lines, the corrections to them, and the money, in the order a customer checks them.',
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
  @Get('statements.html')
  async page(
    @Req() request: Request,
    @Res() response: Response,
    @Query() query: Record<string, unknown>,
  ): Promise<void> {
    const view = await this.viewOf(request, query);

    answerWithDocument(request, response, {
      body: statementHtml(view),
      contentType: 'text/html; charset=utf-8',
    });
  }

  @Described({
    summary: 'The statement, as a file',
    description:
      'The lines may run over several pages, and the table header is repeated on every one of them.',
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
  @Get('statements.pdf')
  async file(
    @Req() request: Request,
    @Res() response: Response,
    @Query() query: Record<string, unknown>,
  ): Promise<void> {
    const view = await this.viewOf(request, query);

    answerWithDocument(request, response, {
      body: await statementPdf(view),
      contentType: 'application/pdf',
      fileName: `statement-${view.period.code}.pdf`,
    });
  }

  @Described({
    summary: 'The statement, as a spreadsheet',
    description:
      'The document a customer puts into their own accounting: the lines, the corrections and the totals.',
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
      '200': 'The file.',
      '304': 'The client already holds this file.',
      '401': 'There is no usable credential.',
    },
  })
  @Get('statements.csv')
  async sheet(
    @Req() request: Request,
    @Res() response: Response,
    @Query() query: Record<string, unknown>,
  ): Promise<void> {
    const view = await this.viewOf(request, query);

    answerWithDocument(request, response, {
      body: statementCsv(view),
      contentType: 'text/csv; charset=utf-8',
      fileName: statementFileName(view),
    });
  }

  private async viewOf(
    request: Request,
    query: Record<string, unknown>,
  ): Promise<ReturnType<typeof statementView>> {
    const body = await this.statement.forTenant(principalOf(request).tenantId, {
      period: query['period'],
      dimension: query['dimension'],
      limit: query['limit'],
      cursor: query['cursor'],
    });
    return statementView({ ...body, generatedAt: this.clock.now().toISOString() });
  }
}
