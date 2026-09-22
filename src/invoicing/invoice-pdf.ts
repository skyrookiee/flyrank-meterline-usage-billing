import { renderUsd } from '../costing/cost-engine';
import {
  BLOCK_AFTER_TABLE,
  BOTTOM_MARGIN,
  MARGIN,
  PAGE_HEIGHT,
  TABLE_BOTTOM,
  TOP_MARGIN,
} from '../documents/geometry';
import {
  COLOURS,
  cardsRow,
  factsStrip,
  linesTable,
  newDocument,
  pageFooters,
  pageHead,
} from '../documents/pdf';
import { amountDue, appendix, breakdown, parties, totals } from './invoice-pdf-sections';
import type { InvoiceView } from './invoice-types';

   
                        
  
                                                                                     
                                                                                           
                                                                       
  
                                                                                          
                                                                                          
                     
   

                                                                                           
const COLUMNS = [
  { label: 'DATE', width: 52 },
  { label: 'EVENT', width: 58 },
  { label: 'DESCRIPTION', width: 221 },
  { label: 'QTY', width: 42, right: true },
  { label: 'UNIT', width: 62, right: true },
  { label: 'AMOUNT', width: 60, right: true },
] as const;

   
                              
  
                                                                                        
                                               
   
export async function invoicePdf(invoice: InvoiceView): Promise<Buffer> {
  const document = newDocument({
    title: `${invoice.number} — ${invoice.billed.name}`,
    author: invoice.seller.name,
    subject: `Usage invoice for ${invoice.period.code}`,
    keywords: 'invoice, usage, billing',
    createdAt: invoice.issuedAt,
  });

  const chunks: Buffer[] = [];
  document.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    document.on('end', () => resolve(Buffer.concat(chunks)));
  });

  render(document, invoice);
  document.end();

  return done;
}

function render(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  drawHeader(document, invoice);
  parties(document, invoice);
  factsStrip(document, [
    { label: 'ISSUED', value: invoice.issuedAt.slice(0, 10) },
    { label: 'DUE', value: invoice.dueAt.slice(0, 10) },
    { label: 'PERIOD', value: invoice.period.code },
    { label: 'PLAN', value: `${invoice.plan.name} (${invoice.plan.code})` },
  ]);
  cardsRow(document, [
    {
      label: 'API CALLS',
      value: String(invoice.dimensions.apiCall.used),
      sub: `of ${invoice.dimensions.apiCall.limit} · ${invoice.dimensions.apiCall.percentUsed}%`,
      amount: invoice.dimensions.apiCall.costUsd,
      percent: invoice.dimensions.apiCall.percentUsed,
    },
    {
      label: 'AI TOKENS',
      value: String(invoice.dimensions.aiToken.used),
      sub: `of ${invoice.dimensions.aiToken.limit} · ${invoice.dimensions.aiToken.percentUsed}%`,
      amount: invoice.dimensions.aiToken.costUsd,
      percent: invoice.dimensions.aiToken.percentUsed,
    },
    {
      label: 'OVERAGE',
      value: String(invoice.totals.overageNano),
      sub: 'units beyond the allowance',
      amount: invoice.totals.overageUsd,
    },
    {
      label: 'AMOUNT DUE',
      value: invoice.totals.totalUsd,
      sub: `due ${invoice.dueAt.slice(0, 10)}`,
      amount: invoice.totals.currency,
      grand: true,
    },
  ]);

  linesTable(
    document,
    COLUMNS,
    invoice.lines.map((line) => ({
      cells: [
        line.occurredAt.slice(0, 10),
        line.eventId.slice(0, 8),
        line.description,
        String(line.quantity),
        renderUsd(line.unitPriceNano),
        line.costUsd,
      ],
    })),
    TABLE_BOTTOM,
  );

  if (document.y + BLOCK_AFTER_TABLE > PAGE_HEIGHT - BOTTOM_MARGIN) {
    document.addPage();
    drawHeader(document, invoice);
  }

  totals(document, invoice);
  amountDue(document, invoice);
  breakdown(document, invoice);
  appendix(document, invoice);

  pageFooters(document, (page, pages) => ({
    left: `${invoice.number} · ${invoice.period.code} · ${invoice.totals.currency}`,
    right: `Page ${page} of ${pages}`,
    note: invoice.note,
  }));
}

                                                                       
function drawHeader(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  pageHead(document, {
    seller: invoice.seller.name,
    kind: 'INVOICE',
    number: invoice.number,
    state: invoice.status.toUpperCase(),
  });

  const address = invoice.seller.address[0];
  if (address !== undefined) {
    document
      .font('Helvetica')
      .fontSize(7)
      .fillColor(COLOURS.muted)
      .text(address, MARGIN, TOP_MARGIN + 22);
  }
  document.y = TOP_MARGIN + 54;
}
