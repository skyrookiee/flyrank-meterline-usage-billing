import { randomBytes } from 'node:crypto';
import type { DatabaseClient } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import { mapRow } from '../database/row-mapper';

   
                    
  
                                                                                       
                                                                    
  
                                                                                           
                                                                                         
                                       
   

const CREDIT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'invoice_id', kind: 'uuid' },
  { name: 'number', kind: 'text' },
  { name: 'amount_nano', kind: 'amount' },
  { name: 'currency', kind: 'text' },
  { name: 'reason', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'issued_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

export interface CreditNote {
  readonly id: string;
  readonly invoiceId: string;
  readonly number: string;
  readonly amountNano: number;
  readonly currency: string;
  readonly reason: string;
  readonly status: string;
  readonly issuedAt: Date;
}

                                       
export interface CreditRequest {
  readonly invoiceId: string;
                                             
  readonly amountNano: number;
  readonly reason: string;
  readonly currency: string;
}

export class CreditNotes {
  constructor(
    private readonly database: DatabaseClient,
    private readonly reads: ReadLayer,
  ) {}

     
                                      
    
                                                                                        
                                         
     
  async issue(tenantId: string, request: CreditRequest): Promise<CreditNote> {
    const answer = await this.database.query(
      `INSERT INTO credit_notes (
         tenant_id, invoice_id, number, amount_nano, currency, reason, status, issued_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'open', now())
       RETURNING id, invoice_id, number, amount_nano, currency, reason, status, issued_at`,
      [
        tenantId,
        request.invoiceId,
        creditNumber(),
        request.amountNano,
        request.currency,
        request.reason,
      ],
    );

    const row = answer.rows[0];
    if (row === undefined) {
      throw new Error('the credit note could not be written.');
    }
    return mapRow(row, CREDIT_COLUMNS, toNote);
  }

     
                                                       
    
                                                                                         
                                                                                            
                         
     
  async ofInvoice(tenantId: string, invoiceId: string): Promise<readonly CreditNote[]> {
    const notes = await this.reads.listPage(
      tenantId,
      'credit_notes',
      CREDIT_COLUMNS,
      {
        orderColumn: 'issued_at',
        tieColumn: 'id',
        ascending: true,
        limit: 1000,
        conditions: [{ column: 'invoice_id', value: invoiceId }],
      },
      toNote,
    );

    return notes.filter((note) => note.status !== 'void');
  }

                                                                       
  async totalFor(tenantId: string, invoiceId: string): Promise<number> {
    const notes = await this.ofInvoice(tenantId, invoiceId);
    return notes.reduce((total, note) => total + note.amountNano, 0);
  }
}

   
                             
  
                                                                                         
                                                                                       
   
function creditNumber(): string {
  return `CR-${new Date().getUTCFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

function toNote(values: ReadValues<typeof CREDIT_COLUMNS>): CreditNote {
  return {
    id: values.id,
    invoiceId: values.invoice_id,
    number: values.number,
    amountNano: values.amount_nano,
    currency: values.currency,
    reason: values.reason,
    status: values.status,
    issuedAt: values.issued_at,
  };
}
