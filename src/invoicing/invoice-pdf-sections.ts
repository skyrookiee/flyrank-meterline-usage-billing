import { renderUsd } from '../costing/cost-engine';
import { CONTENT, MARGIN } from '../documents/geometry';
import { COLOURS, moneyBlock, rule } from '../documents/pdf';
import type { InvoiceView } from './invoice-types';

   
                                                          
  
                                                                                         
                                                                                       
                                                                                          
                                                                                        
   

                                              
export function parties(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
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
      .text(line, left, y, { width: CONTENT / 2 - 12 });
    y = document.y + 1;
  }
}

                                                          
export function totals(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  const items = [
    { label: 'Subtotal', value: invoice.totals.subtotalUsd },
    { label: 'Overage', value: invoice.totals.overageUsd },
    { label: 'Tax', value: invoice.totals.taxUsd },
  ];
  if (invoice.credit.creditedNano > 0) {
    items.push(
      { label: 'Total due', value: `${invoice.totals.totalUsd} ${invoice.totals.currency}` },
      { label: 'Credited', value: invoice.credit.creditedUsd },
    );
  }

  moneyBlock(document, items, {
    label: invoice.credit.creditedNano > 0 ? 'Still due' : 'Total due',
    value:
      invoice.credit.creditedNano > 0
        ? `${invoice.credit.dueUsd} ${invoice.totals.currency}`
        : `${invoice.totals.totalUsd} ${invoice.totals.currency}`,
  });
}

                                                                          
export function amountDue(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  const top = document.y + 6;
  const height = 46;

  document.rect(MARGIN, top, CONTENT, height).fill(COLOURS.panel);
  document.rect(MARGIN, top, CONTENT, height).lineWidth(0.5).strokeColor(COLOURS.rule).stroke();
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

  document.y = top + height + 10;
}

                                                 
export function breakdown(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
  const figures = invoice.breakdown;
  if (figures === null) {
    return;
  }

  let y = document.y + 4;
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

  rule(document, y - 3);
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

                                                                                
export function appendix(document: PDFKit.PDFDocument, invoice: InvoiceView): void {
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

  document.y += 16;
}
