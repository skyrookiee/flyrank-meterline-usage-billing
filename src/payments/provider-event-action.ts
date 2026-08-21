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

                                         
type UnitOfWork = Pick<DatabaseClient, 'transaction'>;

export class ProviderEventAction {
  constructor(
    private readonly database: UnitOfWork,
    private readonly receipts: ProviderEventRecorder,
    private readonly effects: ProviderEventEffect,
  ) {}

     
                                             
    
                                                                                         
                                                                     
     
  async receive(rawBody: Buffer): Promise<ProviderEventAnswer> {
    const event = readProviderEvent(rawBody);

    return this.database.transaction(async (transaction) => {
      const outcome = this.effects.outcomeOf(event.type);
      const receipt = await this.receipts.record(transaction, event, outcome);

      if (receipt === undefined) {
        return { received: true, eventId: event.id, outcome: 'duplicate', duplicate: true };
      }

      await this.effects.apply(transaction, event);
      await this.receipts.markProcessed(transaction, receipt.id);

      return { received: true, eventId: event.id, outcome, duplicate: false };
    });
  }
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

  const document = parsed as { readonly id?: unknown; readonly type?: unknown };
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

  return { id, type, payload: parsed as Record<string, unknown> };
}
