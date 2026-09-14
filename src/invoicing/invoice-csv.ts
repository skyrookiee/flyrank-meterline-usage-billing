import type { InvoiceView } from './invoice-types';

   
                                         
  
                                                                                        
                                                                                         
                         
  
                                                                                         
                                                                                          
           
   

export const CSV_COLUMNS = [
  'event_id',
  'kind',
  'occurred_at',
  'dimension',
  'usage_type',
  'quantity',
  'input_tokens',
  'cached_input_tokens',
  'output_tokens',
  'reasoning_tokens',
  'unit_price_nano',
  'cost_nano',
  'cost_usd',
  'overage_nano',
  'pricing_version',
  'description',
] as const;

   
                         
  
                                                                                          
                                            
   
export function invoiceCsv(invoice: InvoiceView): string {
  const rows = [CSV_COLUMNS.join(',')];

  for (const line of invoice.lines) {
    rows.push(
      [
        line.eventId,
        line.kind,
        line.occurredAt,
        line.dimension,
        line.usageType,
        String(line.quantity),
        String(line.breakdown?.freshInputTokens ?? 0),
        String(line.breakdown?.cachedInputTokens ?? 0),
        String(line.breakdown?.outputTokens ?? 0),
        line.breakdown?.reasoningTokens === null || line.breakdown?.reasoningTokens === undefined
          ? ''
          : String(line.breakdown.reasoningTokens),
        String(line.unitPriceNano),
        String(line.costNano),
        line.costUsd,
        String(line.overageNano),
        line.pricingVersion,
        line.description,
      ]
        .map(escapeCell)
        .join(','),
    );
  }

  rows.push(
    [
      '',
      '',
      '',
      'total',
      '',
      String(invoice.lines.reduce((total, line) => total + line.quantity, 0)),
      '',
      '',
      '',
      '',
      '',
      String(invoice.totals.subtotalNano),
      invoice.totals.subtotalUsd,
      String(invoice.totals.overageNano),
      invoice.pricing.version,
      'Subtotal of the lines above',
    ]
      .map(escapeCell)
      .join(','),
  );

  rows.push(
    [
      '',
      '',
      '',
      'total',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      String(invoice.totals.totalNano),
      invoice.totals.totalUsd,
      '',
      '',
      'Amount due',
    ]
      .map(escapeCell)
      .join(','),
  );

  if (invoice.credit.creditedNano > 0) {
    rows.push(
      [
        '',
        '',
        '',
        'total',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        String(invoice.credit.creditedNano),
        invoice.credit.creditedUsd,
        '',
        '',
        'Credited by credit notes',
      ]
        .map(escapeCell)
        .join(','),
    );

    rows.push(
      [
        '',
        '',
        '',
        'total',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        String(invoice.credit.dueNano),
        invoice.credit.dueUsd,
        '',
        '',
        'Amount still due',
      ]
        .map(escapeCell)
        .join(','),
    );
  }

  return `${rows.join('\r\n')}\r\n`;
}

   
                     
  
                                                                                        
                                                                                          
                                             
   
export function escapeCell(value: string): string {
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

   
                                               
  
                                                                                         
   
export function csvFileName(invoice: InvoiceView): string {
  return `invoice-${invoice.number.replace(/[^A-Za-z0-9._-]/g, '_')}.csv`;
}
