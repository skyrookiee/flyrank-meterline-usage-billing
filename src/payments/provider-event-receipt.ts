import { randomUUID } from 'node:crypto';
import type { Clock } from '../clock';
import type { Transaction } from '../database/database-client';
import { mapRow, RowShapeError } from '../database/row-mapper';
import type { ReadColumn, ReadValues } from '../database/row-mapper';

   
                                      
  
                                                                                          
                                                                                         
                                                                                              
                                                                                           
  
                                                                                       
                                                                                           
                                                                           
   

export const PROVIDER_NAME = 'stripe';

   
                                        
  
                                                                                              
                                                                    
   
export type ProviderEventOutcome = 'ignored' | 'applied';

export interface ProviderEvent {
                                                     
  readonly id: string;
                                              
  readonly type: string;
                                              
  readonly payload: Record<string, unknown>;
}

export interface ProviderEventReceipt {
  readonly id: string;
  readonly provider: string;
  readonly providerEventId: string;
  readonly eventType: string;
  readonly signatureValid: boolean;
  readonly outcome: ProviderEventOutcome;
  readonly payload: Record<string, unknown>;
  readonly receivedAt: Date;
}

                                                    
export interface ProviderEventRecorder {
     
                                     
    
                                                                                       
                                                                     
    
                                                                                           
                                                                                             
                                                                
     
  record(
    transaction: Pick<Transaction, 'query'>,
    event: ProviderEvent,
  ): Promise<ProviderEventReceipt | undefined>;

     
                                                                                  
    
                                                                                                
                                                                                           
     
  markProcessed(
    transaction: Pick<Transaction, 'query'>,
    receiptId: string,
    outcome: ProviderEventOutcome,
  ): Promise<void>;
}

const RECEIPT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'provider', kind: 'text' },
  { name: 'provider_event_id', kind: 'text' },
  { name: 'event_type', kind: 'text' },
  { name: 'signature_valid', kind: 'boolean' },
  { name: 'outcome', kind: 'text' },
  { name: 'payload', kind: 'json' },
  { name: 'received_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

export class ProviderEventReceipts implements ProviderEventRecorder {
  constructor(private readonly clock: Clock) {}

     
                                       
    
                                                                                           
                                                                                            
                                                                                             
     
  async record(
    transaction: Pick<Transaction, 'query'>,
    event: ProviderEvent,
  ): Promise<ProviderEventReceipt | undefined> {
    const names = RECEIPT_COLUMNS.map((column) => column.name).join(', ');
    const placeholders = RECEIPT_COLUMNS.map((_, index) => `$${index + 1}`).join(', ');

    const answer = await transaction.query(
      `INSERT INTO provider_events (${names})
       VALUES (${placeholders})
       ON CONFLICT (provider, provider_event_id) DO NOTHING
       RETURNING ${names}`,
      [
        randomUUID(),
        PROVIDER_NAME,
        event.id,
        event.type,
        true,
        'ignored',
        event.payload,
        this.clock.now(),
      ],
    );

    const row = answer.rows[0];
    return row === undefined ? undefined : mapRow(row, RECEIPT_COLUMNS, toReceipt);
  }

     
                                                                           
    
                                                                                                
                                                                                                 
                                           
     
  async markProcessed(
    transaction: Pick<Transaction, 'query'>,
    receiptId: string,
    outcome: ProviderEventOutcome,
  ): Promise<void> {
    await transaction.query(
      'UPDATE provider_events SET processed_at = $2, outcome = $3 WHERE id = $1',
      [receiptId, this.clock.now(), outcome],
    );
  }
}

function toReceipt(values: ReadValues<typeof RECEIPT_COLUMNS>): ProviderEventReceipt {
  return {
    id: values.id,
    provider: values.provider,
    providerEventId: values.provider_event_id,
    eventType: values.event_type,
    signatureValid: values.signature_valid,
    outcome: outcomeOf(values.outcome),
    payload: values.payload,
    receivedAt: values.received_at,
  };
}

   
                                  
  
                                                                                          
                                                                                             
                                                                                         
   
function outcomeOf(value: string): ProviderEventOutcome {
  if (value === 'ignored' || value === 'applied') {
    return value;
  }
  throw new RowShapeError('outcome', 'is not an outcome the service writes');
}
