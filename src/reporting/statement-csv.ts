import { escapeCell } from '../documents/escape';
import type { StatementView } from './statement-view';

   
                                  
  
                                                                                         
                                                                                         
                             
  
                                                                                         
                                                                                          
           
   

export const STATEMENT_COLUMNS = [
  'kind',
  'event_id',
  'created_at',
  'dimension',
  'quantity',
  'cost_nano',
  'cost_usd',
  'pricing_version',
  'reason',
] as const;

export function statementCsv(view: StatementView): string {
  const rows: string[] = [STATEMENT_COLUMNS.join(',')];

  for (const line of view.lines) {
    rows.push(
      [
        'line',
        line.eventId,
        line.createdAt,
        line.dimension,
        String(line.quantity),
        String(line.costNano),
        line.costUsd,
        line.pricingVersion,
        '',
      ]
        .map(escapeCell)
        .join(','),
    );
  }

  for (const correction of view.corrections) {
    rows.push(
      [
        'correction',
        correction.eventId,
        '',
        correction.dimension,
        String(correction.quantityDelta),
        String(correction.costNanoDelta),
        correction.costDeltaUsd,
        view.pricing.version,
        correction.reason,
      ]
        .map(escapeCell)
        .join(','),
    );
  }

  rows.push(
    [
      'total',
      '',
      '',
      'lines',
      String(view.lines.reduce((total, line) => total + line.quantity, 0)),
      String(view.totals.linesNano),
      view.totals.linesUsd,
      view.pricing.version,
      'The sum of the lines above',
    ]
      .map(escapeCell)
      .join(','),
  );

  rows.push(
    [
      'total',
      '',
      '',
      'corrections',
      String(view.corrections.reduce((total, one) => total + one.quantityDelta, 0)),
      String(view.totals.correctionsNano),
      view.totals.correctionsUsd,
      view.pricing.version,
      'The sum of the corrections above',
    ]
      .map(escapeCell)
      .join(','),
  );

  rows.push(
    [
      'total',
      '',
      '',
      'amount due',
      '',
      String(view.totals.costNano),
      view.totals.costUsd,
      view.pricing.version,
      'The sum of the lines and the corrections',
    ]
      .map(escapeCell)
      .join(','),
  );

  return `${rows.join('\r\n')}\r\n`;
}

export function statementFileName(view: StatementView): string {
  return `statement-${view.period.code.replace(/[^A-Za-z0-9._-]/g, '_')}.csv`;
}
