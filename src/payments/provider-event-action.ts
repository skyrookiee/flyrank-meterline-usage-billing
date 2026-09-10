import type { DatabaseClient } from '../database/database-client';
import type { FieldError } from '../errors/catalogue';
import { ServiceError } from '../errors/service-error';
import type { ProviderEvent, ProviderEventOutcome } from './provider-event-receipt';
import type { ProviderEventRecorder } from './provider-event-receipt';
import type { ProviderEventEffect } from './provider-event-effects';

   
                             
  
                                                                                    
                                                                                         
                                                     
  
                                                                                        
                                                                                           
                                                                               
  
                                                                                          
                                                                                           
                                                                                           
                                     
   

export interface ProviderEventAnswer {
  readonly received: boolean;
                                                     
  readonly eventId: string;
  readonly outcome: ProviderEventOutcome | 'duplicate';
  readonly duplicate: boolean;
}

                                                                      
export const MAX_PROVIDER_EVENT_ATTEMPTS = 8;

                                         
type UnitOfWork = Pick<DatabaseClient, 'transaction'>;

                                                                                 
export interface ProviderEventAlertWriter {
                                                 
  deadLetter(eventId: string, eventType: string, attempts: number, reason: string): Promise<void>;
}

export class ProviderEventAction {
  constructor(
    private readonly database: UnitOfWork,
    private readonly receipts: ProviderEventRecorder,
    private readonly effects: ProviderEventEffect,
    private readonly alerts?: ProviderEventAlertWriter,
  ) {}

     
                                             
    
                                                                                         
                                                                     
     
  async receive(rawBody: Buffer): Promise<ProviderEventAnswer> {
    const event = readProviderEvent(rawBody);

    const attempt = await this.receipts.record(event);
    if (attempt.processed) {
      return { received: true, eventId: event.id, outcome: 'duplicate', duplicate: true };
    }

    try {
      const outcome = await this.database.transaction(async (transaction) =>
        this.effects.apply(transaction, event),
      );
      await this.receipts.markProcessed(attempt.receipt.id, outcome);

      return { received: true, eventId: event.id, outcome, duplicate: false };
    } catch (error) {
      const reason = describe(error);
      await this.receipts.markFailed(attempt.receipt.id, reason);

      if (attempt.receipt.attempts >= MAX_PROVIDER_EVENT_ATTEMPTS) {
        await this.receipts.markDeadLettered(attempt.receipt.id, reason);
        await this.alerts?.deadLetter(event.id, event.type, attempt.receipt.attempts, reason);

                                                                                         
                                                         
        return { received: true, eventId: event.id, outcome: 'rejected', duplicate: false };
      }

      throw error;
    }
  }
}

   
                                            
  
                                                                                          
                           
   
function describe(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return 'the failure was not described';
}

   
                                                        
  
                                                                                           
                                                                                    
                                                                                   
   
export function readProviderEvent(rawBody: Buffer): ProviderEvent {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'body', reason: 'The body is not a JSON document.' }],
    });
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'body', reason: 'The body is not a JSON object.' }],
    });
  }

  const document = parsed as {
    readonly id?: unknown;
    readonly type?: unknown;
    readonly created?: unknown;
  };
  const id = typeof document.id === 'string' && document.id !== '' ? document.id : null;
  const type = typeof document.type === 'string' && document.type !== '' ? document.type : null;

  if (id === null || type === null) {
    const problems: FieldError[] = [];
    if (id === null) {
      problems.push({ field: 'id', reason: 'The event identifier is required.' });
    }
    if (type === null) {
      problems.push({ field: 'type', reason: 'The event type is required.' });
    }
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: problems,
    });
  }

  const created = typeof document.created === 'number' ? new Date(document.created * 1000) : null;

  return {
    id,
    type,
    createdAt: created === null || Number.isNaN(created.getTime()) ? null : created,
    payload: parsed as Record<string, unknown>,
  };
}
