import { renderUsd } from '../costing/cost-engine';
import { escapeHtml } from '../documents/escape';
import { cards, document, facts, foot, head, parties, table, totals } from '../documents/html';
import type { InvoiceView } from './invoice-types';

   
                                 
  
                                                                                           
                                                                                        
                                                       
  
                                                                                          
                                                                                            
                                                   
   
export function invoiceHtml(invoice: InvoiceView): string {
  const amount =
    invoice.credit.creditedNano > 0
      ? { label: 'Still due', value: `${invoice.credit.dueUsd} ${invoice.totals.currency}` }
      : { label: 'Total due', value: `${invoice.totals.totalUsd} ${invoice.totals.currency}` };

  return document({
    title: `${invoice.number} — ${invoice.billed.name}`,
    body: [
      head({
        seller: invoice.seller.name,
        kind: 'INVOICE',
        number: invoice.number,
        state: invoice.status.toUpperCase(),
      }),
      parties(invoice.billed, invoice.seller),
      facts([
        { label: 'Issued', value: invoice.issuedAt.slice(0, 10) },
        { label: 'Due', value: invoice.dueAt.slice(0, 10) },
        { label: 'Period', value: invoice.period.code },
        { label: 'Plan', value: `${invoice.plan.name} (${invoice.plan.code})` },
      ]),
      cards([
        {
          label: 'API calls',
          value: String(invoice.dimensions.apiCall.used),
          sub: `of ${invoice.dimensions.apiCall.limit} · ${invoice.dimensions.apiCall.percentUsed}%`,
          amount: invoice.dimensions.apiCall.costUsd,
          percent: invoice.dimensions.apiCall.percentUsed,
        },
        {
          label: 'AI tokens',
          value: String(invoice.dimensions.aiToken.used),
          sub: `of ${invoice.dimensions.aiToken.limit} · ${invoice.dimensions.aiToken.percentUsed}%`,
          amount: invoice.dimensions.aiToken.costUsd,
          percent: invoice.dimensions.aiToken.percentUsed,
        },
        {
          label: 'Overage',
          value: String(invoice.totals.overageNano),
          sub: 'units beyond the allowance',
          amount: invoice.totals.overageUsd,
        },
        {
          label: 'Amount due',
          value: invoice.totals.totalUsd,
          sub: `due ${invoice.dueAt.slice(0, 10)}`,
          amount: invoice.totals.currency,
          grand: true,
        },
      ]),
      table(
        ['Date', 'Event', 'Description', 'Qty', 'Unit', 'Amount'],
        invoice.lines.map((line) => [
          line.occurredAt.slice(0, 10),
          line.eventId.slice(0, 8),
          line.description,
          String(line.quantity),
          priceOf(line.unitPriceNano),
          line.costUsd,
        ]),
      ),
      totals(
        [
          { label: 'Subtotal', value: invoice.totals.subtotalUsd },
          { label: 'Overage', value: invoice.totals.overageUsd },
          { label: 'Tax', value: invoice.totals.taxUsd },
          ...(invoice.credit.creditedNano > 0
            ? [{ label: 'Credited', value: invoice.credit.creditedUsd }]
            : []),
        ],
        amount,
      ),
      invoice.breakdown === null
        ? ''
        : `<section class="breakdown">
            <h2>AI tokens, by category</h2>
            ${table(
              ['Category', 'Tokens', 'Amount'],
              [
                [
                  'fresh input',
                  String(invoice.breakdown.freshInputTokens),
                  invoice.breakdown.freshInputUsd,
                ],
                [
                  'cached input',
                  String(invoice.breakdown.cachedInputTokens),
                  invoice.breakdown.cachedInputUsd,
                ],
                ['output', String(invoice.breakdown.outputTokens), invoice.breakdown.outputUsd],
                ['the AI lines', '', invoice.breakdown.totalUsd],
              ],
            )}
          </section>`,
      `<section class="amount-due">
        <h2>How to pay</h2>
        <p>Pay <strong>${escapeHtml(invoice.totals.totalUsd)} ${escapeHtml(invoice.totals.currency)}</strong> by ${escapeHtml(invoice.dueAt.slice(0, 10))}. The invoice number names this bill.</p>
        <p class="muted">${escapeHtml(invoice.note)}</p>
      </section>`,
      pricing(invoice),
      `<section class="verification">
        <h2>Verification</h2>
        <p>
          ${invoice.verification.lineCount} lines ·
          line sum ${escapeHtml(invoice.verification.lineSumUsd)} ·
          total ${escapeHtml(invoice.totals.totalUsd)} ·
          currency ${escapeHtml(invoice.totals.currency)}
        </p>
      </section>`,
      foot([
        `${invoice.number} · ${invoice.period.code} · ${invoice.totals.currency}`,
        invoice.note,
      ]),
    ].join('\n'),
  });
}

                                                                   
function pricing(invoice: InvoiceView): string {
  return `<section class="pricing">
    <h2>Prices</h2>
    <p>
      API call ${priceOf(invoice.pricing.apiCallNano)} ·
      fresh input ${priceOf(invoice.pricing.freshInputTokenNano)} ·
      cached input ${priceOf(invoice.pricing.cachedInputTokenNano)} ·
      output ${priceOf(invoice.pricing.outputTokenNano)} ·
      version ${escapeHtml(invoice.pricing.version)}
    </p>
    <p class="muted">
      In nano-USD: ${invoice.pricing.apiCallNano} · ${invoice.pricing.freshInputTokenNano} ·
      ${invoice.pricing.cachedInputTokenNano} · ${invoice.pricing.outputTokenNano}
    </p>
    <p>Every amount on this invoice is the sum of the quantities and the prices above.</p>
  </section>`;
}

function priceOf(nano: number): string {
  return renderUsd(nano);
}
