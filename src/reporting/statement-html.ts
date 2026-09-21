import { document, facts, foot, head, notes, table, totals } from '../documents/html';
import { renderUsd } from '../costing/cost-engine';
import type { StatementView } from './statement-view';

function priceOf(nano: number): string {
  return renderUsd(nano);
}

   
                           
  
                                                                                        
                                                                                          
                                                        
   
export function statementHtml(view: StatementView): string {
  return document({
    title: `Statement ${view.tenant.name} ${view.period.code}`,
    body: [
      head({
        seller: 'Meterline',
        kind: 'STATEMENT',
        number: `${view.tenant.name} · ${view.period.code}`,
      }),
      facts([
        { label: 'Plan', value: `${view.plan.name} (${view.plan.code})` },
        {
          label: 'Period',
          value: `${view.period.start.slice(0, 10)} → ${view.period.end.slice(0, 10)}`,
        },
        { label: 'Lines', value: String(view.lines.length) },
        { label: 'Pricing', value: view.pricing.version },
      ]),
      table(
        ['DATE', 'EVENT', 'DIMENSION', 'QTY', 'AMOUNT'],
        view.lines.map((line) => [
          line.createdAt.slice(0, 10),
          line.eventId.slice(0, 8),
          line.dimension,
          String(line.quantity),
          line.costUsd,
        ]),
      ),
      corrections(view),
      totals(
        [
          { label: 'Lines', value: view.totals.linesUsd },
          { label: 'Corrections', value: view.totals.correctionsUsd },
        ],
        { label: 'Total', value: `${view.totals.costUsd} ${view.totals.currency}` },
      ),
      notes([
        `API call ${priceOf(view.pricing.apiCallNano)} · ` +
          `fresh input ${priceOf(view.pricing.freshInputTokenNano)} · ` +
          `cached input ${priceOf(view.pricing.cachedInputTokenNano)} · ` +
          `output ${priceOf(view.pricing.outputTokenNano)} · ` +
          `version ${view.pricing.version}`,
        `In nano-USD: ${view.pricing.apiCallNano} · ${view.pricing.freshInputTokenNano} · ` +
          `${view.pricing.cachedInputTokenNano} · ${view.pricing.outputTokenNano}`,
        'This is a usage statement, not a tax document.',
      ]),
      foot([`${view.period.code} · ${view.totals.currency}`]),
    ].join('\n'),
  });
}

   
                                
  
                                                                                     
                                                                                       
                                                       
   
function corrections(view: StatementView): string {
  if (view.corrections.length === 0) {
    return '';
  }

  return `<section class="corrections">
    <h2>Corrections</h2>
    ${table(
      ['DATE', 'EVENT', 'REASON', 'QTY', 'AMOUNT'],
      view.corrections.map((correction) => [
        correction.eventId.slice(0, 8),
        correction.eventId.slice(0, 8),
        correction.reason,
        String(correction.quantityDelta),
        correction.costDeltaUsd,
      ]),
    )}
  </section>`;
}
