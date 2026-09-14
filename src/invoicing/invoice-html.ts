import type { InvoiceView } from './invoice-types';

   
                                 
  
                                                                                           
                                                                                        
                                                       
  
                                                                                        
                                
   

   
                
  
                                                                                     
                                                                                 
   
export function invoiceHtml(invoice: InvoiceView): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(invoice.number)} — ${escapeHtml(invoice.billed.name)}</title>
<style>${STYLE}</style>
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
    ${card('API calls', `${invoice.dimensions.apiCall.used}`, `of ${invoice.dimensions.apiCall.limit} · ${invoice.dimensions.apiCall.percentUsed}%`, invoice.dimensions.apiCall.costUsd)}
    ${card('AI tokens', `${invoice.dimensions.aiToken.used}`, `of ${invoice.dimensions.aiToken.limit} · ${invoice.dimensions.aiToken.percentUsed}%`, invoice.dimensions.aiToken.costUsd)}
    ${card('Overage', `${invoice.totals.overageNano}`, 'units beyond the allowance', invoice.totals.overageUsd)}
    ${card('Total due', `${invoice.lines.length}`, 'lines on this invoice', invoice.totals.totalUsd, true)}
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

  <section class="pricing">
    <h2>Prices</h2>
    <p>
      API call ${escapeHtml(nanoText(invoice.pricing.apiCallNano))} ·
      fresh input ${escapeHtml(nanoText(invoice.pricing.freshInputTokenNano))} ·
      cached input ${escapeHtml(nanoText(invoice.pricing.cachedInputTokenNano))} ·
      output ${escapeHtml(nanoText(invoice.pricing.outputTokenNano))} ·
      version ${escapeHtml(invoice.pricing.version)}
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

function card(label: string, value: string, sub: string, amount: string, grand = false): string {
  return `<div class="card${grand ? ' card-grand' : ''}">
        <span class="card-label">${escapeHtml(label)}</span>
        <span class="card-value">${escapeHtml(value)}</span>
        <span class="card-sub">${escapeHtml(sub)}</span>
        <span class="card-amount">${escapeHtml(amount)}</span>
      </div>`;
}

function lineRow(line: InvoiceView['lines'][number]): string {
  const short = line.eventId.slice(0, 8);
  const corrected = line.kind === 'adjustment';
  return `<tr${corrected ? ' class="corrected"' : ''}>
        <td>${escapeHtml(line.occurredAt.slice(0, 10))}</td>
        <td class="mono">${escapeHtml(short)}</td>
        <td>${escapeHtml(line.description)}</td>
        <td class="right mono">${escapeHtml(String(line.quantity))}</td>
        <td class="right mono">${escapeHtml(nanoText(line.unitPriceNano))}</td>
        <td class="right mono">${escapeHtml(line.costUsd)}</td>
      </tr>`;
}

function addressOf(address: readonly string[]): string {
  if (address.length === 0) {
    return '';
  }
  return address.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
}

                                                                                    
function nanoText(nano: number): string {
  return `${nano} nano-USD`;
}

   
                                
  
                                                                                           
   
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const STYLE = `
:root {
  --ink: #111827;
  --muted: #6b7280;
  --rule: #e5e7eb;
  --panel: #f9fafb;
  --accent: #1d4ed8;
  --danger: #b91c1c;
  --success: #047857;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: #f3f4f6;
  color: var(--ink);
  font: 14px/1.5 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
}
.sheet {
  max-width: 900px;
  margin: 32px auto;
  padding: 48px;
  background: #ffffff;
  border: 1px solid var(--rule);
  border-radius: 4px;
}
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px;
  border-bottom: 2px solid var(--ink); padding-bottom: 16px; }
.mark { display: block; font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }
.head p { margin: 0; }
.head-right { text-align: right; }
.kind { font-size: 22px; font-weight: 700; letter-spacing: 0.08em; }
.number { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--muted); }
.status { display: inline-block; margin-top: 6px; padding: 2px 8px; border-radius: 999px;
  font-size: 11px; font-weight: 700; letter-spacing: 0.06em; border: 1px solid var(--rule); }
.status-paid { color: var(--success); border-color: var(--success); }
.status-void { color: var(--danger); border-color: var(--danger); }
.parties { display: flex; gap: 48px; margin: 24px 0; }
.parties > div { flex: 1; }
h2 { margin: 0 0 6px; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase;
  color: var(--muted); }
.parties p { margin: 0; }
.strong { font-weight: 600; }
.meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; padding: 12px 16px;
  background: var(--panel); border: 1px solid var(--rule); border-radius: 4px; }
.meta span { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em;
  color: var(--muted); }
.meta strong { font-weight: 600; }
.summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 16px 0 24px; }
.card { padding: 12px 16px; border: 1px solid var(--rule); border-radius: 4px; }
.card-grand { border-color: var(--accent); border-width: 2px; }
.card-label { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em;
  color: var(--muted); }
.card-value { display: block; font-size: 18px; font-weight: 700; margin-top: 4px; }
.card-sub { display: block; font-size: 12px; color: var(--muted); }
.card-amount { display: block; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-top: 8px; }
table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
th, td { padding: 7px 8px; border-bottom: 1px solid var(--rule); text-align: left;
  font-size: 12px; vertical-align: top; }
th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted);
  border-bottom: 1px solid var(--ink); }
tbody tr:nth-child(even) { background: #f8fafc; }
tr.corrected td { color: var(--danger); }
tr.corrected td:nth-child(3) { color: var(--ink); }
.right { text-align: right; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
.totals { margin-left: auto; width: 320px; }
.totals dl { margin: 0; }
.totals div { display: flex; justify-content: space-between; padding: 6px 0;
  border-bottom: 1px solid var(--rule); }
.totals dt { color: var(--muted); }
.totals dd { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.totals .grand { border-bottom: none; border-top: 2px solid var(--ink); font-weight: 700; font-size: 15px; }
.totals .grand dt { color: var(--ink); }
.pricing, .verification { margin-top: 24px; padding-top: 12px; border-top: 1px solid var(--rule); }
.pricing p, .verification p { margin: 4px 0; font-size: 12px; color: var(--muted); }
.foot { margin-top: 32px; padding-top: 12px; border-top: 1px solid var(--rule); color: var(--muted);
  font-size: 11px; }
.foot p { margin: 2px 0; }
@media print {
  body { background: #ffffff; }
  .sheet { max-width: none; margin: 0; padding: 0; border: none; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  .card, .meta, .totals { page-break-inside: avoid; }
}
`;
