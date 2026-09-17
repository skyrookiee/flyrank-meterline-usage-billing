import { renderUsd } from '../costing/cost-engine';
import { escapeHtml } from '../documents/escape';
import { STYLESHEET } from '../documents/theme';
import type { InvoiceView } from './invoice-types';

   
                                 
  
                                                                                           
                                                                                        
                                                       
  
                                                                                        
                                
   

   
                
  
                                                                                     
                                                                                 
   
export function invoiceHtml(invoice: InvoiceView): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(invoice.number)} — ${escapeHtml(invoice.billed.name)}</title>
<style>${STYLESHEET}</style>
</head>
<body>
<main class="sheet">
  <header class="head">
    <div class="brand">
      <span class="mark">${escapeHtml(invoice.seller.name)}</span>
      ${addressOf(invoice.seller.address)}
    </div>
    <div class="head-right">
      <p class="kind">INVOICE</p>
      <p class="number">${escapeHtml(invoice.number)}</p>
      <p class="status status-${escapeHtml(invoice.status)}">${escapeHtml(invoice.status.toUpperCase())}</p>
    </div>
  </header>

  <section class="parties">
    <div>
      <h2>Billed to</h2>
      <p class="strong">${escapeHtml(invoice.billed.name)}</p>
      ${addressOf(invoice.billed.address)}
      ${invoice.billed.email === undefined ? '' : `<p>${escapeHtml(invoice.billed.email)}</p>`}
      ${invoice.billed.taxId === undefined ? '' : `<p>Tax ID ${escapeHtml(invoice.billed.taxId)}</p>`}
    </div>
    <div>
      <h2>From</h2>
      <p class="strong">${escapeHtml(invoice.seller.name)}</p>
      ${addressOf(invoice.seller.address)}
      ${invoice.seller.email === undefined ? '' : `<p>${escapeHtml(invoice.seller.email)}</p>`}
      ${invoice.seller.taxId === undefined ? '' : `<p>Tax ID ${escapeHtml(invoice.seller.taxId)}</p>`}
    </div>
  </section>

  <section class="meta">
    <div><span>Issued</span><strong>${escapeHtml(invoice.issuedAt.slice(0, 10))}</strong></div>
    <div><span>Due</span><strong>${escapeHtml(invoice.dueAt.slice(0, 10))}</strong></div>
    <div><span>Period</span><strong>${escapeHtml(invoice.period.code)}</strong></div>
    <div><span>Plan</span><strong>${escapeHtml(invoice.plan.name)} (${escapeHtml(invoice.plan.code)})</strong></div>
  </section>

  <section class="summary">
    ${card('API calls', `${invoice.dimensions.apiCall.used}`, `of ${invoice.dimensions.apiCall.limit} · ${invoice.dimensions.apiCall.percentUsed}%`, invoice.dimensions.apiCall.costUsd, false, invoice.dimensions.apiCall.percentUsed)}
    ${card('AI tokens', `${invoice.dimensions.aiToken.used}`, `of ${invoice.dimensions.aiToken.limit} · ${invoice.dimensions.aiToken.percentUsed}%`, invoice.dimensions.aiToken.costUsd, false, invoice.dimensions.aiToken.percentUsed)}
    ${card('Overage', `${invoice.totals.overageNano}`, 'units beyond the allowance', invoice.totals.overageUsd)}
    ${card('Amount due', invoice.totals.totalUsd, `due ${invoice.dueAt.slice(0, 10)}`, invoice.totals.currency, true)}
  </section>

  <table class="lines">
    <thead>
      <tr>
        <th scope="col">Date</th>
        <th scope="col">Event</th>
        <th scope="col">Description</th>
        <th scope="col" class="right">Qty</th>
        <th scope="col" class="right">Unit</th>
        <th scope="col" class="right">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${invoice.lines.map(lineRow).join('\n      ')}
    </tbody>
  </table>

  <section class="totals">
    <dl>
      <div><dt>Subtotal</dt><dd>${escapeHtml(invoice.totals.subtotalUsd)}</dd></div>
      <div><dt>Overage</dt><dd>${escapeHtml(invoice.totals.overageUsd)}</dd></div>
      <div><dt>Tax</dt><dd>${escapeHtml(invoice.totals.taxUsd)}</dd></div>
      <div class="grand"><dt>Total due</dt><dd>${escapeHtml(invoice.totals.totalUsd)} ${escapeHtml(invoice.totals.currency)}</dd></div>
      ${
        invoice.credit.creditedNano > 0
          ? `<div><dt>Credited</dt><dd>${escapeHtml(invoice.credit.creditedUsd)}</dd></div>
      <div class="grand"><dt>Still due</dt><dd>${escapeHtml(invoice.credit.dueUsd)} ${escapeHtml(invoice.totals.currency)}</dd></div>`
          : ''
      }
    </dl>
  </section>

  ${breakdown(invoice)}

  <section class="amount-due">
    <h2>How to pay</h2>
    <p>Pay <strong>${escapeHtml(invoice.totals.totalUsd)} ${escapeHtml(invoice.totals.currency)}</strong> by ${escapeHtml(invoice.dueAt.slice(0, 10))}. The invoice number names this bill.</p>
    <p class="muted">${escapeHtml(invoice.note)}</p>
  </section>

  <section class="pricing">
    <h2>Prices</h2>
    <p>
      API call ${escapeHtml(priceOf(invoice.pricing.apiCallNano))} ·
      fresh input ${escapeHtml(priceOf(invoice.pricing.freshInputTokenNano))} ·
      cached input ${escapeHtml(priceOf(invoice.pricing.cachedInputTokenNano))} ·
      output ${escapeHtml(priceOf(invoice.pricing.outputTokenNano))} ·
      version ${escapeHtml(invoice.pricing.version)}
    </p>
    <p class="muted">
      In nano-USD: ${escapeHtml(String(invoice.pricing.apiCallNano))} ·
      ${escapeHtml(String(invoice.pricing.freshInputTokenNano))} ·
      ${escapeHtml(String(invoice.pricing.cachedInputTokenNano))} ·
      ${escapeHtml(String(invoice.pricing.outputTokenNano))}
    </p>
    <p>Every amount on this invoice is the sum of the quantities and the prices above.</p>
  </section>

  <section class="verification">
    <h2>Verification</h2>
    <p>
      ${invoice.verification.lineCount} lines ·
      line sum ${escapeHtml(invoice.verification.lineSumUsd)} ·
      total ${escapeHtml(invoice.totals.totalUsd)} ·
      currency ${escapeHtml(invoice.totals.currency)}
    </p>
  </section>

  <footer class="foot">
    <p>${escapeHtml(invoice.number)} · ${escapeHtml(invoice.period.code)} · ${escapeHtml(invoice.totals.currency)}</p>
    <p class="note">${escapeHtml(invoice.note)}</p>
  </footer>
</main>
</body>
</html>
`;
}

   
                    
  
                                                                                          
                                                                             
   
function card(
  label: string,
  value: string,
  sub: string,
  amount: string,
  grand = false,
  percent?: number,
): string {
  const share = percent === undefined ? '' : bar(percent);
  return `<div class="card${grand ? ' card-grand' : ''}">
        <span class="card-label">${escapeHtml(label)}</span>
        <span class="card-value">${escapeHtml(value)}</span>
        <span class="card-sub">${escapeHtml(sub)}</span>
        ${share}
        <span class="card-amount">${escapeHtml(amount)}</span>
      </div>`;
}

   
                           
  
                                                                                     
                                                                           
   
function bar(percent: number): string {
  const width = Math.min(100, Math.max(0, percent));
  const full = width >= 100 ? ' bar-full' : '';
  return `<span class="bar${full}"><span style="width:${width}%"></span></span>`;
}

   
                                             
  
                                                                                         
                                                                                       
   
function breakdown(invoice: InvoiceView): string {
  const figures = invoice.breakdown;
  if (figures === null) {
    return '';
  }

  return `<section class="breakdown">
    <h2>AI tokens, by category</h2>
    <table class="lines">
      <tbody>
        <tr><td>fresh input</td><td class="right mono">${escapeHtml(String(figures.freshInputTokens))}</td><td class="right mono">${escapeHtml(figures.freshInputUsd)}</td></tr>
        <tr><td>cached input</td><td class="right mono">${escapeHtml(String(figures.cachedInputTokens))}</td><td class="right mono">${escapeHtml(figures.cachedInputUsd)}</td></tr>
        <tr><td>output</td><td class="right mono">${escapeHtml(String(figures.outputTokens))}</td><td class="right mono">${escapeHtml(figures.outputUsd)}</td></tr>
        <tr class="grand"><td>the AI lines</td><td></td><td class="right mono">${escapeHtml(figures.totalUsd)}</td></tr>
      </tbody>
    </table>
  </section>`;
}

function lineRow(line: InvoiceView['lines'][number]): string {
  const short = line.eventId.slice(0, 8);
  const corrected = line.kind === 'adjustment';
  return `<tr${corrected ? ' class="corrected"' : ''}>
        <td>${escapeHtml(line.occurredAt.slice(0, 10))}</td>
        <td class="mono">${escapeHtml(short)}</td>
        <td>${escapeHtml(line.description)}</td>
        <td class="right mono">${escapeHtml(String(line.quantity))}</td>
        <td class="right mono">${escapeHtml(priceOf(line.unitPriceNano))}</td>
        <td class="right mono">${escapeHtml(line.costUsd)}</td>
      </tr>`;
}

function addressOf(address: readonly string[]): string {
  if (address.length === 0) {
    return '';
  }
  return address.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
}

function priceOf(nano: number): string {
  return renderUsd(nano);
}
