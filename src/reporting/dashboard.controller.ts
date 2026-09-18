import { Controller, Get, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { answerWithDocument } from '../documents/respond';
import { principalOf } from '../identity/principal';
import { Dashboard } from './dashboard';
import { dashboardHtml } from './dashboard-html';
import { Described } from '../http/describe';

   
                       
  
                                                                                         
                                                                                   
                                                       
   
@Controller('v1')
export class DashboardController {
  constructor(private readonly dashboard: Dashboard) {}

  @Described({
    summary: 'The dashboard of the account',
    description:
      'The allowance, the cost, the shape of the month, the recent bills and the alerts. It is a picture of the account and it carries the tenant own figures only.',
    tags: ['reporting'],
    security: true,
    responses: { '200': 'The page.', '401': 'There is no usable credential.' },
  })
  @Get('dashboard')
  async page(@Req() request: Request, @Res() response: Response): Promise<void> {
    const view = await this.dashboard.view(principalOf(request).tenantId);

    answerWithDocument(request, response, {
      body: dashboardHtml(view),
      contentType: 'text/html; charset=utf-8',
    });
  }
}
