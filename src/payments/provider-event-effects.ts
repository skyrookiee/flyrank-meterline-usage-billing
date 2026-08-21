import type { Transaction } from '../database/database-client';
import type { ProviderEvent, ProviderEventOutcome } from './provider-event-receipt';

   
                                      
  
                                                                                            
                                                                
  
                                                                                          
                                                                                              
                                                            
   

export interface ProviderEventEffect {
  outcomeOf(type: string): ProviderEventOutcome;
                                                                             
  apply(transaction: Transaction, event: ProviderEvent): Promise<void>;
}

                                                
type EventHandler = (transaction: Transaction, event: ProviderEvent) => Promise<void>;

   
                                               
  
                                                                                            
                                                                                   
   
const HANDLERS: Readonly<Record<string, EventHandler>> = {};

export class ProviderEventEffects implements ProviderEventEffect {
  outcomeOf(type: string): ProviderEventOutcome {
    return Object.hasOwn(HANDLERS, type) ? 'applied' : 'ignored';
  }

                                                                           
  async apply(transaction: Transaction, event: ProviderEvent): Promise<void> {
    const handler = HANDLERS[event.type];
    if (handler === undefined) {
      return;
    }
    await handler(transaction, event);
  }
}
