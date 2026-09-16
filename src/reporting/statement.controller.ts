import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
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
