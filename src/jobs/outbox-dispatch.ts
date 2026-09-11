import type { OutboxMessage, OutboxSender, OutboxStore } from './outbox';
import type { Job } from './job-runner';

   
                         
  
                                                                                   
                                                                                        
                                                                                     
                                       
   
export class OutboxDispatchJob implements Job {
  readonly name = 'outbox-dispatch';

  constructor(
    private readonly store: OutboxStore,
    private readonly sender: OutboxSender | undefined,
    private readonly maxAttempts = 8,
  ) {}

  async body(): Promise<void> {
    for (const message of await this.store.due()) {
      await this.dispatch(message);
    }
  }

  async dispatch(message: OutboxMessage): Promise<'sent' | 'failed' | 'skipped' | 'given-up'> {
    if (this.sender === undefined) {
      await this.store.markSkipped(message.id, 'no delivery address is configured');
      return 'skipped';
    }

    const sent = await this.sender.send(message);
    if (sent) {
      await this.store.markSent(message.id);
      return 'sent';
    }

    if (message.attempts + 1 >= this.maxAttempts) {
      await this.store.markFailed(message.id, 'the message was refused too many times', 0);
      return 'given-up';
    }

    await this.store.markFailed(message.id, 'the delivery was refused', this.waitFor(message));
    return 'failed';
  }

     
                                              
    
                                                                                    
                                                                        
     
  private waitFor(message: OutboxMessage): number {
    return Math.min(300_000, 1000 * 2 ** Math.min(message.attempts, 8));
  }
}
