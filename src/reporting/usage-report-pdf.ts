import {
  cardsRow,
  dayBars,
  factsStrip,
  moneyBlock,
  newDocument,
  pageFooters,
  pageHead,
  linesTable,
} from '../documents/pdf';
import type { UsageReportView } from './usage-report-view';

   
                              
  
                                                                                        
                                                                                          
                                                                                       
                        
   

                                                                    
const COLUMNS = [
  { label: 'DIMENSION', width: 150 },
  { label: 'USED', width: 90, right: true },
  { label: 'LIMIT', width: 90, right: true },
  { label: 'LEFT', width: 90, right: true },
  { label: 'COST', width: 79, right: true },
] as const;

export async function usageReportPdf(view: UsageReportView): Promise<Buffer> {
  const document = newDocument({
    title: `Usage report ${view.tenant.name} ${view.period.code}`,
    author: view.tenant.name,
    subject: `Usage for ${view.period.code}`,
    keywords: 'usage, report, metering',
    createdAt: view.generatedAt,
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

function draw(document: PDFKit.PDFDocument, view: UsageReportView): void {
  pageHead(document, {
    seller: view.tenant.name,
    kind: 'USAGE REPORT',
    number: view.period.code,
  });

  factsStrip(document, [
    { label: 'PLAN', value: `${view.plan.name} (${view.plan.code})` },
    { label: 'PERIOD', value: view.period.code },
    { label: 'DAYS LEFT', value: String(daysLeft(view)) },
    { label: 'PRICING', value: view.plan.pricingVersion },
  ]);

  cardsRow(document, [
    {
      label: 'API CALLS',
      value: group(view.dimensions.apiCall.used),
      sub: `of ${group(view.dimensions.apiCall.limit)} · ${view.dimensions.apiCall.percentUsed}%`,
      amount: view.dimensions.apiCall.costUsd,
      percent: view.dimensions.apiCall.percentUsed,
    },
    {
      label: 'AI TOKENS',
      value: group(view.dimensions.aiToken.used),
      sub: `of ${group(view.dimensions.aiToken.limit)} · ${view.dimensions.aiToken.percentUsed}%`,
      amount: view.dimensions.aiToken.costUsd,
      percent: view.dimensions.aiToken.percentUsed,
    },
    {
      label: 'COST SO FAR',
      value: view.totals.costUsd,
      sub: `projected ${view.totals.projectedUsd}`,
      amount: `budget ${view.budget.limitUsd}`,
      grand: true,
    },
    {
      label: 'OVERAGE',
      value: group(view.totals.overageNano),
      sub: 'units beyond the allowance',
      amount: view.totals.overageUsd,
    },
  ]);

  dayBars(document, barsOf(view));

  linesTable(document, COLUMNS, [
    {
      cells: [
        'API calls',
        group(view.dimensions.apiCall.used),
        group(view.dimensions.apiCall.limit),
        group(view.dimensions.apiCall.remaining),
        view.dimensions.apiCall.costUsd,
      ],
      right: true,
    },
    {
      cells: [
        'AI tokens',
        group(view.dimensions.aiToken.used),
        group(view.dimensions.aiToken.limit),
        group(view.dimensions.aiToken.remaining),
        view.dimensions.aiToken.costUsd,
      ],
      right: true,
    },
  ]);

  moneyBlock(
    document,
    [
      { label: 'Subtotal', value: view.totals.costUsd },
      { label: 'Overage', value: view.totals.overageUsd },
    ],
    { label: 'Total', value: `${view.totals.costUsd} ${view.totals.currency}` },
  );

  prices(document, view);

  pageFooters(document, (page, pages) => ({
    left: `${view.period.code} · ${view.totals.currency} · usage report`,
    right: `Page ${page} of ${pages}`,
  }));
}

function prices(document: PDFKit.PDFDocument, view: UsageReportView): void {
  let y = document.y + 6;

  document.font('Helvetica-Bold').fontSize(7).fillColor('#6b7280').text('PRICES', 48, y);
  y += 11;
  document
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#111827')
    .text(`Priced under version ${view.plan.pricingVersion}.`, 48, y, { width: 499 });
  y = document.y + 4;
  document
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#6b7280')
    .text('This is a usage report, not a tax document.', 48, y);

  document.y = document.y + 16;
}

   
                                  
  
                                                                                       
                       
   
function barsOf(
  view: UsageReportView,
): readonly { readonly day: string; readonly height: number }[] {
  const tallest = view.days.reduce((most, day) => Math.max(most, Math.abs(day.costNano)), 0);

  return view.days.map((day) => ({
    day: day.day,
    height: tallest === 0 ? 0 : Math.abs(day.costNano) / tallest,
  }));
}

                                                    
function daysLeft(view: UsageReportView): number {
  const end = Date.parse(view.period.end);
  const now = Date.parse(view.generatedAt);
  if (!Number.isFinite(end) || !Number.isFinite(now)) {
    return 0;
  }
  return Math.max(0, Math.ceil((end - now) / 86_400_000));
}

   
                                            
  
                                                                                
   
function group(value: number): string {
  return value.toLocaleString('en-US');
}
