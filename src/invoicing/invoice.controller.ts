import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Described } from '../http/describe';
import { createHash } from 'node:crypto';
import { ServiceError } from '../errors/service-error';
import { principalOf } from '../identity/principal';
import { invoiceCsv, csvFileName } from './invoice-csv';
import { invoiceHtml } from './invoice-html';
import { invoicePdf } from './invoice-pdf';
import { InvoiceService } from './invoice-service';
import type { InvoiceSummary } from './invoice-service';
import type { InvoiceView } from './invoice-types';

   
                      
  
                                                                                         
                                                                                       
                                                                                      
                        
  
                                                                                           
                                                        
   
@Controller('v1/invoices')
export class InvoiceController {
  constructor(private readonly invoices: InvoiceService) {}

                                             
  @Described({
    summary: 'The months invoices',
    description: 'One invoice per period, finalized once.',
    tags: ['invoicing'],
    security: true,
    responses: { '200': 'One page of invoices.' },
  })
  @Get()
  async list(
    @Req() request: Request,
    @Query() query: Record<string, unknown>,
  ): Promise<{ readonly items: readonly InvoiceSummary[] }> {
    const items = await this.invoices.list(principalOf(request).tenantId, {
      period: query['period'],
      status: query['status'],
      limit: query['limit'],
      cursor: query['cursor'],
    });
    return { items };
  }

                                                               
  @Described({
    summary: 'One invoice, as a document a program reads',
    description:
      'The same invoice is also readable as a page, as a PDF and as a spreadsheet, and all four carry the same figures.',
    tags: ['invoicing'],
    security: true,
    parameters: [
      { name: 'number', in: 'path', required: true, description: 'The number of the invoice.' },
    ],
    formats: [
      { suffix: 'html', summary: 'One invoice, as a printable page' },
      { suffix: 'pdf', summary: 'One invoice, as a file to download' },
      { suffix: 'csv', summary: 'One invoice, as a spreadsheet' },
    ],
    responses: { '200': 'The invoice.', '404': 'There is no such invoice.' },
  })
  @Get(':number')
  async read(
    @Req() request: Request,
    @Param('number') address: string,
    @Res() response: Response,
  ): Promise<void> {
    const wanted = wantedFormat(address);
    const invoice = await this.invoices.read(principalOf(request).tenantId, wanted.number);

    if (wanted.format === 'html') {
      response
        .status(HttpStatus.OK)
        .type('text/html; charset=utf-8')
        .setHeader('Cache-Control', 'private, no-store')
        .send(invoiceHtml(invoice));
      return;
    }

    if (wanted.format === 'pdf') {
      const bytes = await invoicePdf(invoice);
      const digest = createHash('sha256').update(bytes).digest('hex');

      if (request.headers['if-none-match'] === `"${digest}"`) {
        response.status(HttpStatus.NOT_MODIFIED).end();
        return;
      }

      response
        .status(HttpStatus.OK)
        .type('application/pdf')
        .setHeader('ETag', `"${digest}"`)
        .setHeader('Cache-Control', 'private, no-store')
        .setHeader('Content-Disposition', `attachment; filename="${pdfFileName(invoice)}"`)
        .send(bytes);
      return;
    }

    if (wanted.format === 'csv') {
      response
        .status(HttpStatus.OK)
        .type('text/csv; charset=utf-8')
        .setHeader('Cache-Control', 'private, no-store')
        .setHeader('Content-Disposition', `attachment; filename="${csvFileName(invoice)}"`)
        .send(invoiceCsv(invoice));
      return;
    }

    response.status(HttpStatus.OK).type('application/json').send(invoice);
  }

     
                                        
    
                                                                                          
                                       
     
  @Described({
    summary: 'Freezes a month into an invoice',
    description:
      'The lines are a snapshot, so a later correction to the ledger is a correction to a later invoice and not to this one.',
    tags: ['invoicing'],
    security: true,
    parameters: [
      { name: 'period', in: 'path', required: true, description: 'The start of the period.' },
    ],
    responses: { '200': 'The invoice.', '400': 'The period is not the start of a period.' },
  })
  @Post(':period/finalize')
  @HttpCode(HttpStatus.OK)
  async finalize(@Req() request: Request, @Param('period') period: string): Promise<InvoiceView> {
    const tenantId = principalOf(request).tenantId;
    const start = new Date(period);

    if (Number.isNaN(start.getTime())) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [{ field: 'period', reason: 'The period is not the start of a period.' }],
      });
    }

    return this.invoices.finalize(tenantId, start);
  }
}

export interface WantedDocument {
  readonly number: string;
  readonly format: 'json' | 'html' | 'pdf' | 'csv';
}

   
                                 
  
                                                                                           
                                                                         
   
export function wantedFormat(address: string): WantedDocument {
  for (const format of ['html', 'pdf', 'csv'] as const) {
    if (address.endsWith(`.${format}`)) {
      return { number: address.slice(0, -(format.length + 1)), format };
    }
  }
  return { number: address, format: 'json' };
}

   
                                               
  
                                                                                         
   
export function pdfFileName(invoice: InvoiceView): string {
  return `invoice-${invoice.number.replace(/[^A-Za-z0-9._-]/g, '_')}.pdf`;
}
