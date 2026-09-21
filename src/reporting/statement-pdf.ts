import { renderUsd } from '../costing/cost-engine';
import {
  factsStrip,
  linesTable,
  moneyBlock,
  newDocument,
  pageFooters,
  pageHead,
} from '../documents/pdf';
import { CONTENT, MARGIN, BOTTOM_MARGIN, MONEY_BLOCK, PAGE_HEIGHT } from '../documents/geometry';
import type { StatementView } from './statement-view';

   
                           
  
                                                                                        
                                                                                       
                                                                                  
   

                                                               
const LINE_COLUMNS = [
  { label: 'DATE', width: 62 },
  { label: 'EVENT', width: 70 },
  { label: 'DIMENSION', width: 90 },
  { label: 'QTY', width: 60, right: true },
  { label: 'AMOUNT', width: 90, right: true },
] as const;

                                                                     
const CORRECTION_COLUMNS = [
  { label: 'EVENT', width: 70 },
  { label: 'REASON', width: 182 },
  { label: 'QTY', width: 60, right: true },
  { label: 'AMOUNT', width: 90, right: true },
] as const;

export async function statementPdf(view: StatementView): Promise<Buffer> {
  const document = newDocument({
    title: `Statement ${view.tenant.name} ${view.period.code}`,
    author: view.tenant.name,
    subject: `Usage for ${view.period.code}`,
    keywords: 'statement, usage, billing',
    createdAt: view.period.start,
  });

  const chunks: Buffer[] = [];
  document.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    document.on('end', () => resolve(Buffer.concat(chunks)));
  });

  draw(document, view);
  document.end();

  return done;
}

function draw(document: PDFKit.PDFDocument, view: StatementView): void {
  pageHead(document, {
    seller: view.tenant.name,
    kind: 'STATEMENT',
    number: view.period.code,
  });

  factsStrip(document, [
    { label: 'PLAN', value: `${view.plan.name} (${view.plan.code})` },
    { label: 'PERIOD', value: view.period.code },
    { label: 'LINES', value: String(view.lines.length) },
    { label: 'PRICING', value: view.pricing.version },
  ]);

  linesTable(
    document,
    LINE_COLUMNS,
    view.lines.map((line) => ({
      cells: [
        line.createdAt.slice(0, 10),
        line.eventId.slice(0, 8),
        line.dimension,
        String(line.quantity),
        line.costUsd,
      ],
      right: true,
    })),
    PAGE_HEIGHT - BOTTOM_MARGIN - MONEY_BLOCK,
  );

  if (view.corrections.length > 0) {
    heading(document, 'CORRECTIONS');
    linesTable(
      document,
      CORRECTION_COLUMNS,
      view.corrections.map((correction) => ({
        cells: [
          correction.eventId.slice(0, 8),
          correction.reason,
          String(correction.quantityDelta),
          correction.costDeltaUsd,
        ],
        right: true,
      })),
      PAGE_HEIGHT - BOTTOM_MARGIN - MONEY_BLOCK,
    );
  }

  moneyBlock(
    document,
    [
      { label: 'Lines', value: view.totals.linesUsd },
      { label: 'Corrections', value: view.totals.correctionsUsd },
    ],
    { label: 'Total', value: `${view.totals.costUsd} ${view.totals.currency}` },
  );

  prices(document, view);

  pageFooters(document, (page, pages) => ({
    left: `${view.period.code} · ${view.totals.currency} · statement`,
    right: `Page ${page} of ${pages}`,
  }));
}

function heading(document: PDFKit.PDFDocument, text: string): void {
  document
    .font('Helvetica-Bold')
    .fontSize(7)
    .fillColor('#6b7280')
    .text(text, MARGIN, document.y + 6);
  document.y += 18;
}

function prices(document: PDFKit.PDFDocument, view: StatementView): void {
  let y = document.y + 6;

  document.font('Helvetica-Bold').fontSize(7).fillColor('#6b7280').text('PRICES', MARGIN, y);
  y += 11;
  document
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#111827')
    .text(
      `API call ${renderUsd(view.pricing.apiCallNano)} · ` +
        `fresh input ${renderUsd(view.pricing.freshInputTokenNano)} · ` +
        `cached input ${renderUsd(view.pricing.cachedInputTokenNano)} · ` +
        `output ${renderUsd(view.pricing.outputTokenNano)} · ` +
        `version ${view.pricing.version}`,
      MARGIN,
      y,
      { width: CONTENT },
    );
  y = document.y + 4;
  document
    .font('Courier')
    .fontSize(7)
    .fillColor('#6b7280')
    .text(
      `In nano-USD: ${view.pricing.apiCallNano} · ${view.pricing.freshInputTokenNano} · ` +
        `${view.pricing.cachedInputTokenNano} · ${view.pricing.outputTokenNano}`,
      MARGIN,
      y,
    );
  y = document.y + 4;
  document
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#6b7280')
    .text('This is a usage statement, not a tax document.', MARGIN, y);

  document.y = document.y + 16;
}
