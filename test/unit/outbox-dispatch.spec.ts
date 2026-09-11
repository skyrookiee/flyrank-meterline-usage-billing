import { OutboxDispatchJob } from '../../src/jobs/outbox-dispatch';
import type { OutboxMessage, OutboxSender } from '../../src/jobs/outbox';

   
                         
  
                                                                                         
                                                                                        
   
describe('the outbox dispatcher', () => {
  const message = (attempts: number): OutboxMessage => ({
    id: 'message-1',
    tenantId: 'tenant-1',
    kind: 'quota_threshold',
    payload: { threshold: 80 },
    attempts,
  });

  class InMemoryStore {
    readonly sent: string[] = [];
    readonly failed: { readonly id: string; readonly reason: string }[] = [];
    readonly skipped: { readonly id: string; readonly reason: string }[] = [];
    messages: readonly OutboxMessage[] = [];

    async due(limit = 50): Promise<readonly OutboxMessage[]> {
      void limit;
      return Promise.resolve(this.messages);
    }

    async markSent(id: string): Promise<void> {
      this.sent.push(id);
      return Promise.resolve();
    }

    async markFailed(id: string, reason: string): Promise<void> {
      this.failed.push({ id, reason });
      return Promise.resolve();
    }

    async markSkipped(id: string, reason: string): Promise<void> {
      this.skipped.push({ id, reason });
      return Promise.resolve();
    }
  }

                                                                  
  class ScriptedSender implements OutboxSender {
    readonly sent: OutboxMessage[] = [];
    constructor(private readonly accepted: boolean) {}

    async send(message: OutboxMessage): Promise<boolean> {
      this.sent.push(message);
      return Promise.resolve(this.accepted);
    }
  }

  it('UT-OBS-02 sends the messages that are owed', async () => {
    const store = new InMemoryStore();
    const sender = new ScriptedSender(true);
    store.messages = [message(0)];
    const job = new OutboxDispatchJob(store as never, sender);

    await job.body();

    console.log('the sent messages', store.sent);

    expect(sender.sent).toHaveLength(1);
    expect(store.sent).toEqual(['message-1']);
  });

  it('UT-OBS-02 leaves a refused message for another try', async () => {
    const store = new InMemoryStore();
    const sender = new ScriptedSender(false);
    store.messages = [message(0)];
    const job = new OutboxDispatchJob(store as never, sender);

    const outcome = await job.dispatch(message(0));

    console.log('the outcome of a refused message', outcome);

    expect(outcome).toBe('failed');
    expect(store.failed).toHaveLength(1);
    expect(store.sent).toHaveLength(0);
  });

  it('UT-OBS-02 gives up on a message that is refused too many times', async () => {
    const store = new InMemoryStore();
    const sender = new ScriptedSender(false);
    const job = new OutboxDispatchJob(store as never, sender, 3);

    const outcome = await job.dispatch(message(3));

    console.log('the outcome of a message that keeps failing', outcome);

    expect(outcome).toBe('given-up');
    expect(store.failed).toHaveLength(1);
  });

  it('UT-OBS-02 skips the messages when there is nowhere to send them', async () => {
    const store = new InMemoryStore();
    store.messages = [message(0)];
    const job = new OutboxDispatchJob(store as never, undefined);

    const outcome = await job.dispatch(message(0));

    console.log('the outcome when no address is configured', outcome);

    expect(outcome).toBe('skipped');
    expect(store.skipped).toHaveLength(1);
  });
});
