import PDFDocument from 'pdfkit';
import { renderUsd } from '../costing/cost-engine';
import {
  BLOCK_AFTER_TABLE,
  BOTTOM_MARGIN,
  CONTENT,
  FOOTER_Y,
  MARGIN,
  PAGE_HEIGHT,
  TABLE_BOTTOM,
  TABLE_ROW_HEIGHT,
  TOP_MARGIN,
} from '../documents/geometry';
import type { InvoiceView } from './invoice-types';

   
                        
  
                                                                                       
                                                                                         
                                                                                     
  
                                                                                     
                                                                                           
   

const COLOURS = {
  ink: '#111827',
  muted: '#6b7280',
  rule: '#e5e7eb',
  panel: '#f9fafb',
  accent: '#1d4ed8',
  danger: '#b91c1c',
} as const;

                                                              
const COLUMNS = {
  date: 52,
  event: 58,
  description: 199,
  quantity: 42,
  unit: 62,
  amount: 60,
} as const;

   
                                       
  
                                                                                          
                                                                            
   
const CARD_HEIGHT = 72;

   
                              
  
                                                                                        
                                               
   
export async function invoicePdf(invoice: InvoiceView): Promise<Buffer> {
  const document = new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    info: {
      Title: `${invoice.number} — ${invoice.billed.name}`,
      Author: invoice.seller.name,
      Subject: `Usage invoice for ${invoice.period.code}`,
      Keywords: 'invoice, usage, billing',
      CreationDate: new Date(invoice.issuedAt),
      ModDate: new Date(invoice.issuedAt),
    },
    bufferPages: true,
  });

  const chunks: Buffer[] = [];
  document.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    document.on('end', () => resolve(Buffer.concat(chunks)));
  });

  draw(document, invoice);
  document.end();

  return done;
}
function draw(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  let drawn = 0;

  const newPage = (): void => {
    header(document, invoice);
    drawn = 0;
  };

  header(document, invoice);

  const body = (): void => {
    parties(document, invoice);
    meta(document, invoice);
    summary(document, invoice);
  };
  body();

                                                                                       
  tableHeader(document);

  for (const line of invoice.lines) {
                                                                                        
                                                                                       
                                                        
    if (document.y + TABLE_ROW_HEIGHT > TABLE_BOTTOM) {
      document.addPage();
      newPage();
      tableHeader(document);
    }
    tableRow(document, line, drawn % 2 === 1);
    drawn += 1;
  }

                                                                                     
                                                                   
  if (document.y + BLOCK_AFTER_TABLE > PAGE_HEIGHT - BOTTOM_MARGIN) {
    document.addPage();
    newPage();
  }

  totals(document, invoice);
  amountDue(document, invoice);
  breakdown(document, invoice);
  appendix(document, invoice);

                                                                                   
  const range = document.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    document.switchToPage(index);
    footer(document, invoice, index - range.start + 1, range.count);
  }
}

function header(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  document
    .font('Helvetica-Bold')
    .fontSize(18)
    .fillColor(COLOURS.ink)
    .text(invoice.seller.name, MARGIN, TOP_MARGIN, { width: CONTENT / 2 });

  document
    .font('Helvetica-Bold')
    .fontSize(14)
    .text('INVOICE', MARGIN + CONTENT / 2, TOP_MARGIN, { width: CONTENT / 2, align: 'right' });

  document
    .font('Courier')
    .fontSize(9)
    .fillColor(COLOURS.muted)
    .text(invoice.number, MARGIN + CONTENT / 2, TOP_MARGIN + 18, {
      width: CONTENT / 2,
      align: 'right',
    });

  document
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor(invoice.status === 'void' ? COLOURS.danger : COLOURS.ink)
    .text(invoice.status.toUpperCase(), MARGIN + CONTENT / 2, TOP_MARGIN + 31, {
      width: CONTENT / 2,
      align: 'right',
    });

  for (const line of invoice.seller.address) {
    document
      .font('Helvetica')
      .fontSize(7)
      .fillColor(COLOURS.muted)
      .text(line, MARGIN, TOP_MARGIN + 22);
    break;
  }

  rule(document, TOP_MARGIN + 46);
  document.y = TOP_MARGIN + 54;
}

                                              
function parties(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  const half = CONTENT / 2 - 12;

                                                                                 
                                                                                  
                                                    
  const top = document.y;

  column(document, MARGIN, top, 'BILLED TO', [
    invoice.billed.name,
    ...invoice.billed.address,
    ...(invoice.billed.email === undefined ? [] : [invoice.billed.email]),
    ...(invoice.billed.taxId === undefined ? [] : [`Tax ID ${invoice.billed.taxId}`]),
  ]);

  column(document, MARGIN + half + 24, top, 'FROM', [
    invoice.seller.name,
    ...invoice.seller.address,
    ...(invoice.seller.email === undefined ? [] : [invoice.seller.email]),
    ...(invoice.seller.taxId === undefined ? [] : [`Tax ID ${invoice.seller.taxId}`]),
  ]);

  document.y += 10;
}

function column(
  document: PDFKit.PDFDocument,
  left: number,
  top: number,
  heading: string,
  lines: readonly string[],
): void {
  document.font('Helvetica-Bold').fontSize(7).fillColor(COLOURS.muted).text(heading, left, top);
  let y = top + 11;

  for (const line of lines) {
    document
      .font('Helvetica')
      .fontSize(9)
      .fillColor(COLOURS.ink)
      .text(line, left, y, {
        width: CONTENT / 2 - 12,
      });
    y = document.y + 1;
  }
}

function meta(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  const top = document.y;
  const width = CONTENT / 4;

  document.rect(MARGIN, top, CONTENT, 34).fill(COLOURS.panel);
  document.rect(MARGIN, top, CONTENT, 34).lineWidth(0.5).strokeColor(COLOURS.rule).stroke();

  const facts: readonly (readonly [string, string])[] = [
    ['ISSUED', invoice.issuedAt.slice(0, 10)],
    ['DUE', invoice.dueAt.slice(0, 10)],
    ['PERIOD', invoice.period.code],
    ['PLAN', `${invoice.plan.name} (${invoice.plan.code})`],
  ];

  facts.forEach(([label, value], index) => {
    const left = MARGIN + 12 + index * width;
    document
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor(COLOURS.muted)
      .text(label, left, top + 8);
    document
      .font('Helvetica')
      .fontSize(9)
      .fillColor(COLOURS.ink)
      .text(value, left, top + 18, {
        width: width - 16,
      });
  });

  document.y = top + 44;
}

function summary(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  const top = document.y;
  const width = (CONTENT - 24) / 4;

  const cards: readonly (readonly [string, string, string, string, boolean, number | undefined])[] =
    [
      [
        'API CALLS',
        `${invoice.dimensions.apiCall.used}`,
        `of ${invoice.dimensions.apiCall.limit} · ${invoice.dimensions.apiCall.percentUsed}%`,
        invoice.dimensions.apiCall.costUsd,
        false,
        invoice.dimensions.apiCall.percentUsed,
      ],
      [
        'AI TOKENS',
        `${invoice.dimensions.aiToken.used}`,
        `of ${invoice.dimensions.aiToken.limit} · ${invoice.dimensions.aiToken.percentUsed}%`,
        invoice.dimensions.aiToken.costUsd,
        false,
        invoice.dimensions.aiToken.percentUsed,
      ],
      [
        'OVERAGE',
        `${invoice.totals.overageNano}`,
        'units beyond the allowance',
        invoice.totals.overageUsd,
        false,
        undefined,
      ],
      [
        'AMOUNT DUE',
        invoice.totals.totalUsd,
        `due ${invoice.dueAt.slice(0, 10)}`,
        invoice.totals.currency,
        true,
        undefined,
      ],
    ];

  const cardWidth = width;

  cards.forEach(([label, value, sub, amount, grand, percent], index) => {
    const left = MARGIN + index * (width + 8);
    document
      .rect(left, top, width, CARD_HEIGHT)
      .lineWidth(grand ? 1.5 : 0.5)
      .strokeColor(grand ? COLOURS.accent : COLOURS.rule)
      .stroke();
    if (grand) {
      document.rect(left, top, width, CARD_HEIGHT).fill(COLOURS.panel);
    }

    document
      .font('Helvetica-Bold')
      .fontSize(6.5)
      .fillColor(COLOURS.muted)
      .text(label, left + 8, top + 7);
    document
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(COLOURS.ink)
      .text(value, left + 8, top + 17);
    document
      .font('Helvetica')
      .fontSize(6.5)
      .fillColor(COLOURS.muted)
      .text(sub, left + 8, top + 34);

    if (percent !== undefined) {
      const share = Math.min(100, Math.max(0, percent));
      document.rect(left + 8, top + 44, cardWidth - 16, 3).fill(COLOURS.rule);
      document
        .rect(left + 8, top + 44, ((cardWidth - 16) * share) / 100, 3)
        .fill(share >= 100 ? COLOURS.danger : COLOURS.accent);
    }

    document
      .font('Courier')
      .fontSize(9)
      .fillColor(COLOURS.ink)
      .text(amount, left + 8, top + 54);
  });

  document.y = top + CARD_HEIGHT + 10;
}

function tableHeader(document: PDFKit.PDFDocument): void {
  const top = document.y;
  document.font('Helvetica-Bold').fontSize(6.5).fillColor(COLOURS.muted);
  document.text('DATE', MARGIN, top, { width: COLUMNS.date });
  document.text('EVENT', MARGIN + COLUMNS.date, top, { width: COLUMNS.event });
  document.text('DESCRIPTION', MARGIN + COLUMNS.date + COLUMNS.event, top, {
    width: COLUMNS.description,
  });
  document.text('QTY', MARGIN + COLUMNS.date + COLUMNS.event + COLUMNS.description, top, {
    width: COLUMNS.quantity,
    align: 'right',
  });
  document.text(
    'UNIT',
    MARGIN + COLUMNS.date + COLUMNS.event + COLUMNS.description + COLUMNS.quantity,
    top,
    {
      width: COLUMNS.unit,
      align: 'right',
    },
  );
  document.text('AMOUNT', MARGIN + CONTENT - COLUMNS.amount, top, {
    width: COLUMNS.amount,
    align: 'right',
  });

  document.y = top + 11;
  rule(document, document.y);
  document.y += 6;
}

function tableRow(
  document: PDFKit.PDFDocument,
  line: InvoiceView['lines'][number],
  shaded: boolean,
): void {
  const top = document.y;
  const height = 12;

  if (shaded) {
    document.rect(MARGIN, top - 2, CONTENT, height).fill('#f8fafc');
  }

  document.font('Helvetica').fontSize(7).fillColor(COLOURS.ink);
  document.text(line.occurredAt.slice(0, 10), MARGIN, top, { width: COLUMNS.date });
  document.font('Courier').text(line.eventId.slice(0, 8), MARGIN + COLUMNS.date, top, {
    width: COLUMNS.event,
  });
  document.font('Helvetica').text(line.description, MARGIN + COLUMNS.date + COLUMNS.event, top, {
    width: COLUMNS.description,
    ellipsis: true,
    lineBreak: false,
  });
  document
    .font('Courier')
    .text(String(line.quantity), MARGIN + COLUMNS.date + COLUMNS.event + COLUMNS.description, top, {
      width: COLUMNS.quantity,
      align: 'right',
    });
  document.text(
    renderUsd(line.unitPriceNano),
    MARGIN + COLUMNS.date + COLUMNS.event + COLUMNS.description + COLUMNS.quantity,
    top,
    {
      width: COLUMNS.unit,
      align: 'right',
    },
  );
  document.font('Courier-Bold').text(line.costUsd, MARGIN + CONTENT - COLUMNS.amount, top, {
    width: COLUMNS.amount,
    align: 'right',
  });

  document.y = top + height;
  document
    .moveTo(MARGIN, document.y - 3)
    .lineTo(MARGIN + CONTENT, document.y - 3)
    .lineWidth(0.25)
    .strokeColor(COLOURS.rule)
    .stroke();
  document.y += 2;
}

function totals(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  const width = 220;
  const left = MARGIN + CONTENT - width;
  let y = document.y + 8;

  const row = (label: string, value: string, grand = false): void => {
    document
      .font(grand ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(grand ? 11 : 8.5)
      .fillColor(grand ? COLOURS.ink : COLOURS.muted);
    document.text(label, left, y, { width: width / 2 });
    document
      .font('Courier')
      .fontSize(grand ? 11 : 8.5)
      .fillColor(COLOURS.ink)
      .text(value, left + width / 2, y, { width: width / 2, align: 'right' });
    y += grand ? 18 : 13;
  };

  row('Subtotal', invoice.totals.subtotalUsd);
  row('Overage', invoice.totals.overageUsd);
  row('Tax', invoice.totals.taxUsd);
  rule(document, y - 3);
  y += 4;
  row('Total due', `${invoice.totals.totalUsd} ${invoice.totals.currency}`, true);

                                                                                       
                                                      
  if (invoice.credit.creditedNano > 0) {
    y += 4;
    row('Credited', invoice.credit.creditedUsd);
    row('Still due', `${invoice.credit.dueUsd} ${invoice.totals.currency}`, true);
  }

  document.y = y + 6;
}

   
                                          
  
                                                                                    
                                                                                         
                                                           
   
function amountDue(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  const top = document.y + 6;

  document.rect(MARGIN, top, CONTENT, 46).fill(COLOURS.panel);
  document.rect(MARGIN, top, CONTENT, 46).lineWidth(0.5).strokeColor(COLOURS.rule).stroke();

  document
    .font('Helvetica-Bold')
    .fontSize(7)
    .fillColor(COLOURS.muted)
    .text('AMOUNT DUE', MARGIN + 12, top + 9);

  document
    .font('Helvetica-Bold')
    .fontSize(15)
    .fillColor(COLOURS.ink)
    .text(`${invoice.totals.totalUsd} ${invoice.totals.currency}`, MARGIN + 12, top + 20);

  document
    .font('Helvetica')
    .fontSize(8)
    .fillColor(COLOURS.muted)
    .text(
      `Pay by ${invoice.dueAt.slice(0, 10)}. The invoice number names this bill.`,
      MARGIN + 200,
      top + 20,
      { width: CONTENT - 212 },
    );

  document.y = top + 56;
}

   
                                             
  
                                                                                     
                                                                          
   
function breakdown(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  const figures = invoice.breakdown;
  if (figures === null) {
    return;
  }

  let y = document.y + 8;

  document
    .font('Helvetica-Bold')
    .fontSize(7)
    .fillColor(COLOURS.muted)
    .text('AI TOKENS, BY CATEGORY', MARGIN, y);
  y += 12;

  const row = (label: string, quantity: number, amount: string): void => {
    document.font('Helvetica').fontSize(8).fillColor(COLOURS.ink).text(label, MARGIN, y);
    document
      .font('Courier')
      .fontSize(8)
      .fillColor(COLOURS.ink)
      .text(String(quantity), MARGIN + CONTENT - 160, y, { width: 60, align: 'right' });
    document.text(amount, MARGIN + CONTENT - 90, y, { width: 90, align: 'right' });
    y += 13;
  };

  row('fresh input', figures.freshInputTokens, renderUsd(figures.freshInputNano));
  row('cached input', figures.cachedInputTokens, renderUsd(figures.cachedInputNano));
  row('output', figures.outputTokens, renderUsd(figures.outputNano));

  document
    .moveTo(MARGIN, y - 3)
    .lineTo(MARGIN + CONTENT, y - 3)
    .lineWidth(0.5)
    .stroke();
  document
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor(COLOURS.ink)
    .text('the AI lines', MARGIN, y + 2);
  document
    .font('Courier-Bold')
    .fontSize(8)
    .fillColor(COLOURS.ink)
    .text(figures.totalUsd, MARGIN + CONTENT - 90, y + 2, { width: 90, align: 'right' });

  document.y = y + 18;
}

function appendix(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  let y = document.y + 6;

  document.font('Helvetica-Bold').fontSize(7).fillColor(COLOURS.muted).text('PRICES', MARGIN, y);
  y += 11;
  document
    .font('Helvetica')
    .fontSize(8)
    .fillColor(COLOURS.ink)
    .text(
      `API call ${renderUsd(invoice.pricing.apiCallNano)} · ` +
        `fresh input ${renderUsd(invoice.pricing.freshInputTokenNano)} · ` +
        `cached input ${renderUsd(invoice.pricing.cachedInputTokenNano)} · ` +
        `output ${renderUsd(invoice.pricing.outputTokenNano)} · ` +
        `version ${invoice.pricing.version}`,
      MARGIN,
      y,
      { width: CONTENT },
    );
  y = document.y + 4;
  document
    .font('Courier')
    .fontSize(7)
    .fillColor(COLOURS.muted)
    .text(
      `In nano-USD: ${invoice.pricing.apiCallNano} · ${invoice.pricing.freshInputTokenNano} · ` +
        `${invoice.pricing.cachedInputTokenNano} · ${invoice.pricing.outputTokenNano}`,
      MARGIN,
      y,
    );
  y = document.y + 4;
  document
    .font('Helvetica')
    .fontSize(8)
    .fillColor(COLOURS.muted)
    .text(
      'Every amount on this invoice is the sum of the quantities and the prices above.',
      MARGIN,
      y,
    );

  y = document.y + 12;
  document
    .font('Helvetica-Bold')
    .fontSize(7)
    .fillColor(COLOURS.muted)
    .text('VERIFICATION', MARGIN, y);
  y += 11;
  document
    .font('Helvetica')
    .fontSize(8)
    .fillColor(COLOURS.ink)
    .text(
      `${invoice.verification.lineCount} lines · line sum ${invoice.verification.lineSumUsd} · ` +
        `total ${invoice.totals.totalUsd} · currency ${invoice.totals.currency}`,
      MARGIN,
      y,
      { width: CONTENT },
    );

  document.y = document.y + 16;
}

function footer(
  document: PDFKit.PDFDocument,
  invoice: InvoiceView,
  page: number,
  pages: number,
): void {
  const y = FOOTER_Y;

  document
    .font('Helvetica')
    .fontSize(7)
    .fillColor(COLOURS.muted)
    .text(`${invoice.number} · ${invoice.period.code} · ${invoice.totals.currency}`, MARGIN, y, {
      width: CONTENT / 2,
    });
  document.text(`Page ${page} of ${pages}`, MARGIN + CONTENT / 2, y, {
    width: CONTENT / 2,
    align: 'right',
  });
  document.text(invoice.note, MARGIN, y + 10, { width: CONTENT });
}

function rule(document: PDFKit.PDFDocument, y: number): void {
  document
    .moveTo(MARGIN, y)
    .lineTo(MARGIN + CONTENT, y)
    .lineWidth(0.5)
    .strokeColor(COLOURS.rule)
    .stroke();
}
