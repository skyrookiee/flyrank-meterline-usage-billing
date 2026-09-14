import type { DatabaseClient, Transaction } from '../database/database-client';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';

   
                          
  
                                                                                      
                                                                                         
                                                                                       
          
   

export const INVOICE_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'number', kind: 'text' },
  { name: 'period_start', kind: 'timestamp' },
  { name: 'period_end', kind: 'timestamp' },
  { name: 'status', kind: 'text' },
  { name: 'currency', kind: 'text' },
  { name: 'plan_code', kind: 'text' },
  { name: 'pricing_version', kind: 'text' },
  { name: 'subtotal_nano', kind: 'amount' },
  { name: 'overage_nano', kind: 'amount' },
  { name: 'tax_nano', kind: 'amount' },
  { name: 'total_nano', kind: 'amount' },
  { name: 'line_count', kind: 'integer' },
  { name: 'issued_at', kind: 'timestamp' },
  { name: 'due_at', kind: 'timestamp' },
  { name: 'finalized_at', kind: 'optional_timestamp' },
  { name: 'paid_at', kind: 'optional_timestamp' },
  { name: 'voided_at', kind: 'optional_timestamp' },
  { name: 'void_reason', kind: 'optional_text' },
  { name: 'pdf_sha256', kind: 'optional_text' },
  { name: 'created_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

                                                    
export const LINE_COLUMNS = [
  { name: 'event_id', kind: 'uuid' },
  { name: 'occurred_at', kind: 'timestamp' },
  { name: 'dimension', kind: 'text' },
  { name: 'usage_type', kind: 'text' },
  { name: 'quantity', kind: 'integer' },
  { name: 'unit_price_nano', kind: 'amount' },
  { name: 'cost_nano', kind: 'amount' },
  { name: 'overage_nano', kind: 'amount' },
  { name: 'breakdown', kind: 'optional_json' },
  { name: 'description', kind: 'text' },
  { name: 'pricing_version', kind: 'text' },
  { name: 'kind', kind: 'text' },
] as const satisfies readonly ReadColumn[];

export interface InvoiceRow {
  readonly id: string;
  readonly number: string;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly status: string;
  readonly currency: string;
  readonly planCode: string;
  readonly pricingVersion: string;
  readonly subtotalNano: number;
  readonly overageNano: number;
  readonly taxNano: number;
  readonly totalNano: number;
  readonly lineCount: number;
  readonly issuedAt: Date;
  readonly dueAt: Date;
  readonly finalizedAt: Date | null;
  readonly paidAt: Date | null;
  readonly voidedAt: Date | null;
  readonly voidReason: string | null;
  readonly pdfSha256: string | null;
  readonly createdAt: Date;
}

export interface InvoiceLineRow {
  readonly eventId: string;
  readonly occurredAt: Date;
  readonly dimension: string;
  readonly usageType: string;
  readonly quantity: number;
  readonly unitPriceNano: number;
  readonly costNano: number;
  readonly overageNano: number;
  readonly breakdown: Record<string, unknown> | null;
  readonly description: string;
  readonly pricingVersion: string;
  readonly kind: string;
}

export interface InvoiceToWrite {
  readonly tenantId: string;
     
                                    
    
                                                                                           
                                                                                           
                                                                                  
     
  readonly numberOf: (sequence: number) => string;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly currency: string;
  readonly planCode: string;
  readonly pricingVersion: string;
  readonly subtotalNano: number;
  readonly overageNano: number;
  readonly taxNano: number;
  readonly totalNano: number;
  readonly issuedAt: Date;
  readonly dueAt: Date;
  readonly lines: readonly InvoiceLineToWrite[];
}

export interface InvoiceLineToWrite {
  readonly eventId: string;
  readonly occurredAt: Date;
  readonly dimension: string;
  readonly usageType: string;
  readonly quantity: number;
  readonly unitPriceNano: number;
  readonly costNano: number;
  readonly overageNano: number;
  readonly breakdown: Record<string, unknown> | null;
  readonly description: string;
  readonly pricingVersion: string;
  readonly kind: 'event' | 'adjustment';
}

export class InvoiceStore {
  constructor(
    private readonly database: DatabaseClient,
    private readonly reads: ReadLayer,
  ) {}

                                                              
  async findByPeriod(tenantId: string, periodStart: Date): Promise<InvoiceRow | undefined> {
    const found = await this.reads.listScoped(
      tenantId,
      'invoices',
      INVOICE_COLUMNS,
      { conditions: [{ column: 'period_start', value: periodStart }] },
      toInvoice,
    );
    return found[0];
  }

                                                               
  async findByNumber(tenantId: string, number: string): Promise<InvoiceRow | undefined> {
    const found = await this.reads.listScoped(
      tenantId,
      'invoices',
      INVOICE_COLUMNS,
      { conditions: [{ column: 'number', value: number }] },
      toInvoice,
    );
    return found[0];
  }

     
                                                
    
                                                                                         
                                                                                          
                                                                            
     
  async closedPeriods(now: Date): Promise<readonly { tenantId: string; periodStart: Date }[]> {
    const answer = await this.database.query(
      `SELECT DISTINCT tenant_id, period_start
         FROM usage_events
        WHERE period_end <= $1
        ORDER BY tenant_id, period_start`,
      [now],
    );

    return answer.rows.map((row) => ({
      tenantId: String(row['tenant_id']),
      periodStart: row['period_start'] as Date,
    }));
  }

  async lines(invoiceId: string): Promise<readonly InvoiceLineRow[]> {
    const answer = await this.database.query(
      `SELECT event_id, occurred_at, dimension, usage_type, quantity, unit_price_nano,
              cost_nano, overage_nano, breakdown, description, pricing_version, kind
         FROM invoice_lines
        WHERE invoice_id = $1
        ORDER BY occurred_at, id`,
      [invoiceId],
    );
    return answer.rows.map((row) => mapRow(row, LINE_COLUMNS, toLine));
  }

     
                                                                               
    
                                                                                          
                                                                                           
                                                             
     
  async write(invoice: InvoiceToWrite): Promise<InvoiceRow> {
    return this.database.transaction(async (tx) => {
      const sequence = await this.nextSequence(tx, invoice.periodStart);
      const number = invoice.numberOf(sequence);

      const answer = await tx.query(
        `INSERT INTO invoices (
           tenant_id, number, period_start, period_end, status, currency, plan_code,
           pricing_version, subtotal_nano, overage_nano, tax_nano, total_nano, line_count,
           issued_at, due_at, finalized_at
         )
         VALUES ($1, $2, $3, $4, 'open', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $13)
         RETURNING ${INVOICE_COLUMNS.map((column) => column.name).join(', ')}`,
        [
          invoice.tenantId,
          number,
          invoice.periodStart,
          invoice.periodEnd,
          invoice.currency,
          invoice.planCode,
          invoice.pricingVersion,
          invoice.subtotalNano,
          invoice.overageNano,
          invoice.taxNano,
          invoice.totalNano,
          invoice.lines.length,
          invoice.issuedAt,
          invoice.dueAt,
        ],
      );

      const row = answer.rows[0];
      if (row === undefined) {
        throw new Error('the invoice could not be written.');
      }
      const written = mapRow(row, INVOICE_COLUMNS, toInvoice);

      for (const line of invoice.lines) {
        await tx.query(
          `INSERT INTO invoice_lines (
             invoice_id, event_id, occurred_at, dimension, usage_type, quantity,
             unit_price_nano, cost_nano, overage_nano, breakdown, description, pricing_version,
             kind
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
          [
            written.id,
            line.eventId,
            line.occurredAt,
            line.dimension,
            line.usageType,
            line.quantity,
            line.unitPriceNano,
            line.costNano,
            line.overageNano,
            line.breakdown === null ? null : JSON.stringify(line.breakdown),
            line.description,
            line.pricingVersion,
            line.kind,
          ],
        );
      }

      return written;
    });
  }

     
                                             
    
                                                                                         
                                                                                      
                                                                                         
                                                                     
     
  private async nextSequence(tx: Transaction, periodStart: Date): Promise<number> {
    const held = await tx.query(
      `INSERT INTO invoice_counters (period_start, next_seq)
       VALUES ($1, 2)
       ON CONFLICT (period_start)
       DO UPDATE SET next_seq = invoice_counters.next_seq + 1
       RETURNING next_seq`,
      [periodStart],
    );

    const row = held.rows[0];
    const sequence = row === undefined ? 1 : Number(row['next_seq']) - 1;
    return Number.isSafeInteger(sequence) && sequence > 0 ? sequence : 1;
  }

                                                                                            
  async recordDigest(invoiceId: string, digest: string): Promise<void> {
    await this.database.query(
      'UPDATE invoices SET pdf_sha256 = $2, updated_at = now() WHERE id = $1',
      [invoiceId, digest],
    );
  }
}

function toInvoice(values: ReadValues<typeof INVOICE_COLUMNS>): InvoiceRow {
  return {
    id: values.id,
    number: values.number,
    periodStart: values.period_start,
    periodEnd: values.period_end,
    status: values.status,
    currency: values.currency,
    planCode: values.plan_code,
    pricingVersion: values.pricing_version,
    subtotalNano: values.subtotal_nano,
    overageNano: values.overage_nano,
    taxNano: values.tax_nano,
    totalNano: values.total_nano,
    lineCount: values.line_count,
    issuedAt: values.issued_at,
    dueAt: values.due_at,
    finalizedAt: values.finalized_at,
    paidAt: values.paid_at,
    voidedAt: values.voided_at,
    voidReason: values.void_reason,
    pdfSha256: values.pdf_sha256,
    createdAt: values.created_at,
  };
}

function toLine(values: ReadValues<typeof LINE_COLUMNS>): InvoiceLineRow {
  return {
    eventId: values.event_id,
    occurredAt: values.occurred_at,
    dimension: values.dimension,
    usageType: values.usage_type,
    quantity: values.quantity,
    unitPriceNano: values.unit_price_nano,
    costNano: values.cost_nano,
    overageNano: values.overage_nano,
    breakdown: values.breakdown,
    description: values.description,
    pricingVersion: values.pricing_version,
    kind: values.kind,
  };
}
