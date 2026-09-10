import { randomUUID } from 'node:crypto';
import type { Clock } from '../clock';
import type { DatabaseClient, Transaction } from '../database/database-client';
import { mapRow, RowShapeError } from '../database/row-mapper';
import type { ReadColumn, ReadValues } from '../database/row-mapper';

   
                                      
  
                                                                                       
                                                                                      
                                                                            
  
                                                                                      
                                                                                         
                                                                                       
                             
  
                                                                                       
                                                                                           
                                                                           
   

export const PROVIDER_NAME = 'stripe';

   
                                        
  
                                                                                         
                                                                                       
                                                                                       
                                                             
   
export type ProviderEventOutcome = 'ignored' | 'stale' | 'applied' | 'rejected';

export interface ProviderEvent {
                                                     
  readonly id: string;
                                                  
  readonly type: string;
                                                                            
  readonly createdAt: Date | null;
                                              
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
  readonly attempts: number;
  readonly deadLetteredAt: Date | null;
}

   
                                             
  
                                                                                        
                                                                                         
                                       
   
export interface ReceiptAttempt {
  readonly receipt: ProviderEventReceipt;
                                                      
  readonly processed: boolean;
}

                                                    
export interface ProviderEventRecorder {
     
                                                                                       
    
                                                                                     
                                                                                         
                                               
     
  record(event: ProviderEvent): Promise<ReceiptAttempt>;
     
                                                                                  
    
                                                                                           
                                                                                      
              
     
  markProcessed(receiptId: string, outcome: ProviderEventOutcome): Promise<void>;
     
                                             
    
                                                                                        
                                                                 
     
  markFailed(receiptId: string, reason: string): Promise<void>;
     
                                                                               
     
  markDeadLettered(receiptId: string, reason: string): Promise<void>;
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
  { name: 'attempts', kind: 'integer' },
  { name: 'dead_lettered_at', kind: 'optional_timestamp' },
] as const satisfies readonly ReadColumn[];

export class ProviderEventReceipts implements ProviderEventRecorder {
  constructor(
    private readonly clock: Clock,
    private readonly database: DatabaseClient,
  ) {}

     
                                       
    
                                                                                         
                                                                                            
                                                                                     
                                                                    
     
  async record(event: ProviderEvent): Promise<ReceiptAttempt> {
    const names = RECEIPT_COLUMNS.map((column) => column.name).join(', ');

    const inserted = await this.database.query(
      `INSERT INTO provider_events (
         provider, provider_event_id, event_type, signature_valid, outcome, payload,
         provider_created_at, attempts, received_at
       )
       VALUES ($1, $2, $3, true, 'ignored', $4, $5, 1, $6)
       ON CONFLICT (provider, provider_event_id) DO NOTHING
       RETURNING ${names}`,
      [
        PROVIDER_NAME,
        event.id,
        event.type,
        JSON.stringify(event.payload),
        event.createdAt,
        this.clock.now(),
      ],
    );

    const fresh = inserted.rows[0];
    if (fresh !== undefined) {
      return { receipt: mapRow(fresh, RECEIPT_COLUMNS, toReceipt), processed: false };
    }

                                                                                    
                                                                                       
                                                             
    const counted = await this.database.query(
      `UPDATE provider_events
          SET attempts = attempts + 1
        WHERE provider = $1 AND provider_event_id = $2
        RETURNING ${names}`,
      [PROVIDER_NAME, event.id],
    );

    const row = counted.rows[0];
    if (row === undefined) {
      throw new Error('the receipt could not be read.');
    }
    const receipt = mapRow(row, RECEIPT_COLUMNS, toReceipt);

    return {
      receipt,
      processed: receipt.outcome === 'applied' || receipt.outcome === 'ignored',
    };
  }

     
                                    
    
                                                                                           
                                                                                 
     
  async markProcessed(receiptId: string, outcome: ProviderEventOutcome): Promise<void> {
    await this.database.query(
      'UPDATE provider_events SET processed_at = $2, outcome = $3 WHERE id = $1',
      [receiptId, this.clock.now(), outcome],
    );
  }

                                                 
  async markFailed(receiptId: string, reason: string): Promise<void> {
    await this.database.query(
      `UPDATE provider_events
          SET outcome = 'rejected', last_error = $2, processed_at = NULL
        WHERE id = $1`,
      [receiptId, safeReason(reason)],
    );
  }

                                                                                   
  async markDeadLettered(receiptId: string, reason: string): Promise<void> {
    await this.database.query(
      `UPDATE provider_events
          SET outcome = 'rejected', last_error = $2, dead_lettered_at = $3
        WHERE id = $1`,
      [receiptId, safeReason(reason), this.clock.now()],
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
    attempts: values.attempts,
    deadLetteredAt: values.dead_lettered_at,
  };
}

   
                                  
  
                                                                                          
                                                                                             
                                                                                         
   
function outcomeOf(value: string): ProviderEventOutcome {
  if (value === 'ignored' || value === 'stale' || value === 'applied' || value === 'rejected') {
    return value;
  }
  throw new RowShapeError('outcome', 'is not an outcome the service writes');
}

   
                                         
  
                                                                                         
                                                                                          
   
function safeReason(reason: string): string {
  return reason
    .replace(/\n\s*at\s+[^\n]*/g, '')
    .replace(/\s*at\s+[^\s(]*\s*\([^)]*\)/g, '')
    .replace(/\s*[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[a connection string]')
    .replace(/\b(password|secret|token|api[_-]?key|credential)\b\s*[:=]\s*\S+/gi, '$1=[withheld]')
    .slice(0, 500);
}

export function newReceiptId(): string {
  return randomUUID();
}

export type { Transaction };
