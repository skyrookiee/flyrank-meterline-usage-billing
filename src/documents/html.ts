import { escapeHtml } from './escape';
import { STYLESHEET } from './theme';

   
                                     
  
                                                                                          
                                                                                          
                                                                                       
                      
  
                                                                                
   

export interface Party {
                          
  readonly name: string;
                                                 
  readonly address: readonly string[];
                                                         
  readonly email?: string | undefined;
                                                     
  readonly taxId?: string | undefined;
}

export interface Fact {
  readonly label: string;
  readonly value: string;
}

export interface Card {
  readonly label: string;
                                             
  readonly value: string;
  readonly sub?: string | undefined;
  readonly amount?: string | undefined;
                                                                  
  readonly percent?: number | undefined;
                                                              
  readonly grand?: boolean | undefined;
}

   
                
  
                                                                                     
                                                                                 
   
export function document(options: { readonly title: string; readonly body: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(options.title)}</title>
<style>${STYLESHEET}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<main class="sheet" id="main">
${options.body}
</main>
</body>
</html>
`;
}

   
                          
  
                                                                                     
                                                                                       
             
   
export function head(options: {
  readonly seller: string;
  readonly kind: string;
  readonly number: string;
  readonly state?: string | undefined;
}): string {
  return `<header class="head">
    <div class="brand">
      <span class="mark">${escapeHtml(options.seller)}</span>
    </div>
    <div class="head-right">
      <p class="kind">${escapeHtml(options.kind)}</p>
      <p class="number">${escapeHtml(options.number)}</p>
      ${options.state === undefined ? '' : `<p class="status">${escapeHtml(options.state)}</p>`}
    </div>
  </header>`;
}

                                             
export function parties(billed: Party, seller: Party): string {
  return `<section class="parties">
    <div>
      <h2>Billed to</h2>
      ${partyLines(billed)}
    </div>
    <div>
      <h2>From</h2>
      ${partyLines(seller)}
    </div>
  </section>`;
}

function partyLines(party: Party): string {
  const lines = [
    `<p class="strong">${escapeHtml(party.name)}</p>`,
    ...party.address.map((line) => `<p>${escapeHtml(line)}</p>`),
    ...(party.email === undefined || party.email === ''
      ? []
      : [`<p>${escapeHtml(party.email)}</p>`]),
    ...(party.taxId === undefined || party.taxId === ''
      ? []
      : [`<p>Tax ID ${escapeHtml(party.taxId)}</p>`]),
  ];
  return lines.join('\n      ');
}

export function facts(items: readonly Fact[]): string {
  const cells = items
    .map(
      (fact) =>
        `<div><span>${escapeHtml(fact.label)}</span><strong>${escapeHtml(fact.value)}</strong></div>`,
    )
    .join('\n    ');
  return `<section class="meta">
    ${cells}
  </section>`;
}

export function cards(items: readonly Card[]): string {
  const drawn = items.map(card).join('\n    ');
  return `<section class="summary">
    ${drawn}
  </section>`;
}

function card(item: Card): string {
  const percent = item.percent ?? 0;
  const full = percent >= 100;
  return `<div class="card${item.grand === true ? ' card-grand' : ''}">
        <span class="card-label">${escapeHtml(item.label)}</span>
        <span class="card-value">${escapeHtml(item.value)}</span>
        ${item.sub === undefined ? '' : `<span class="card-sub">${escapeHtml(item.sub)}</span>`}
        ${
          item.percent === undefined
            ? ''
            : `<span class="bar${full ? ' bar-full' : ''}"><span style="width:${Math.min(100, Math.max(0, percent))}%"></span></span>`
        }
        ${item.amount === undefined ? '' : `<span class="card-amount">${escapeHtml(item.amount)}</span>`}
      </div>`;
}

   
                    
  
                                                                
   
export function table(columns: readonly string[], rows: readonly (readonly string[])[]): string {
  const head = columns
    .map(
      (column, index) =>
        `<th scope="col"${index === 0 ? '' : ' class="right"'}>${escapeHtml(column)}</th>`,
    )
    .join('\n        ');

  const body = rows
    .map(
      (row) =>
        `<tr>\n        ${row
          .map(
            (cell, index) =>
              `<td${index === 0 ? '' : ' class="right mono"'}>${escapeHtml(cell)}</td>`,
          )
          .join('\n        ')}\n      </tr>`,
    )
    .join('\n      ');

  return `<div class="table-wrap"><table class="lines">
    <thead>
      <tr>
        ${head}
      </tr>
    </thead>
    <tbody>
      ${body}
    </tbody>
  </table></div>`;
}

                                                              
export function totals(
  items: readonly { readonly label: string; readonly value: string }[],
  grand: { readonly label: string; readonly value: string },
): string {
  const rows = items
    .map(
      (item) => `<div><dt>${escapeHtml(item.label)}</dt><dd>${escapeHtml(item.value)}</dd></div>`,
    )
    .join('\n      ');

  return `<section class="totals">
    <dl>
      ${rows}
      <div class="grand"><dt>${escapeHtml(grand.label)}</dt><dd>${escapeHtml(grand.value)}</dd></div>
    </dl>
  </section>`;
}

export function notes(paragraphs: readonly string[]): string {
  const written = paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('\n    ');
  return `<section class="notes">
    ${written}
  </section>`;
}

export function foot(lines: readonly string[]): string {
  const written = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n    ');
  return `<footer class="foot">
    ${written}
  </footer>`;
}

   
                                      
  
                                                                                      
                                                                      
   
export function dayBars(
  days: readonly {
    readonly day: string;
    readonly height: number;
                                                              
    readonly value?: string;
  }[],
): string {
  const bars = days
    .map((day) => `<span style="height:${Math.max(1, Math.round(day.height * 100))}%"></span>`)
    .join('');

  const first = days[0]?.day ?? '';
  const last = days[days.length - 1]?.day ?? '';
  const summary =
    days.length === 0
      ? 'No days in this period.'
      : `The month by day, from ${first} to ${last}. The tallest day fills the chart.`;
  const rows = days
    .map(
      (day) =>
        `<tr><td>${escapeHtml(day.day)}</td><td class="right">${escapeHtml(day.value ?? '')}</td></tr>`,
    )
    .join('\n        ');

  return `<section class="days-block">
    <h2>The month by day</h2>
    <div class="days" role="img" aria-label="${escapeHtml(summary)}">${bars}</div>
    <div class="days-label" aria-hidden="true"><span>${escapeHtml(first)}</span><span>${escapeHtml(last)}</span></div>
    <table class="visually-hidden">
      <caption>${escapeHtml(summary)}</caption>
      <thead><tr><th scope="col">Day</th><th scope="col" class="right">Cost</th></tr></thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  </section>`;
}
