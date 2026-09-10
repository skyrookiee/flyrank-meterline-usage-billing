import { randomUUID } from 'node:crypto';
import type { Clock } from '../../src/clock';
import type { Transaction } from '../../src/database/database-client';
import { ServiceError } from '../../src/errors/service-error';
import type {
  ProviderEvent,
  ProviderEventOutcome,
  ProviderEventReceipt,
  ProviderEventRecorder,
  ReceiptAttempt,
} from '../../src/payments/provider-event-receipt';
import type { ProviderEventEffect } from '../../src/payments/provider-event-effects';
import {
  MAX_PROVIDER_EVENT_ATTEMPTS,
  ProviderEventAction,
} from '../../src/payments/provider-event-action';
import type { ProviderEventAnswer } from '../../src/payments/provider-event-action';
import { SignatureVerifier } from '../../src/payments/signature-verifier';
import { WebhookController } from '../../src/payments/webhook.controller';
import { signEvent, WEBHOOK_SECRET } from '../helpers/signed-event';

   
                                                
  
                                                                                           
                                                                                           
                                                                                          
                                          
  
                                                                                           
                                                                                         
                                                                                        
                                                    
  
                                                                                              
                                                                                               
                                     
   

const FIXED_MOMENT = new Date('2026-04-01T12:00:00.000Z');

const CLOCK: Clock = { now: () => FIXED_MOMENT };

                                                    
function nowSeconds(): number {
  return Math.floor(FIXED_MOMENT.getTime() / 1000);
}

class InMemoryReceipts implements ProviderEventRecorder {
  readonly rows: ProviderEventReceipt[] = [];
  readonly calls: string[] = [];

  record(event: ProviderEvent): Promise<ReceiptAttempt> {
    this.calls.push('record');
    const existing = this.rows.find((row) => row.providerEventId === event.id);
    if (existing !== undefined) {
      const counted = { ...existing, attempts: existing.attempts + 1 };
      this.rows[this.rows.indexOf(existing)] = counted;
      return Promise.resolve({
        receipt: counted,
        processed: counted.outcome === 'applied' || counted.outcome === 'ignored',
      });
    }

    const receipt: ProviderEventReceipt = {
      id: randomUUID(),
      provider: 'stripe',
      providerEventId: event.id,
      eventType: event.type,
      signatureValid: true,
      outcome: 'ignored',
      payload: event.payload,
      receivedAt: FIXED_MOMENT,
      attempts: 1,
      deadLetteredAt: null,
    };
    this.rows.push(receipt);
    return Promise.resolve({ receipt, processed: false });
  }

  markProcessed(receiptId: string, outcome: ProviderEventOutcome): Promise<void> {
    this.calls.push(`markProcessed:${receiptId}`);
    const row = this.rows.find((candidate) => candidate.id === receiptId);
    if (row !== undefined) {
      this.rows[this.rows.indexOf(row)] = { ...row, outcome };
    }
    return Promise.resolve();
  }

  markFailed(receiptId: string, reason: string): Promise<void> {
    void reason;
    this.calls.push(`markFailed:${receiptId}`);
    const row = this.rows.find((candidate) => candidate.id === receiptId);
    if (row !== undefined) {
      this.rows[this.rows.indexOf(row)] = { ...row, outcome: 'rejected' };
    }
    return Promise.resolve();
  }

  markDeadLettered(receiptId: string, reason: string): Promise<void> {
    void reason;
    this.calls.push(`markDeadLettered:${receiptId}`);
    const row = this.rows.find((candidate) => candidate.id === receiptId);
    if (row !== undefined) {
      this.rows[this.rows.indexOf(row)] = {
        ...row,
        outcome: 'rejected',
        deadLetteredAt: FIXED_MOMENT,
      };
    }
    return Promise.resolve();
  }
}

                                                            
class CountingEffect implements ProviderEventEffect {
  applied = 0;
  readonly calls: string[] = [];
  readonly transactions: unknown[] = [];
                                             
  outcome: ProviderEventOutcome = 'ignored';
                                                                 
  failure: Error | null = null;

  apply(transaction: Transaction, event: ProviderEvent): Promise<ProviderEventOutcome> {
    this.calls.push(`apply:${event.id}`);
    this.transactions.push(transaction);
    this.applied += 1;
    if (this.failure !== null) {
      return Promise.reject(this.failure);
    }
    return Promise.resolve(this.outcome);
  }
}

class CountingAlerts {
  readonly raised: { readonly eventId: string; readonly attempts: number }[] = [];

  deadLetter(eventId: string, eventType: string, attempts: number): Promise<void> {
    void eventType;
    this.raised.push({ eventId, attempts });
    return Promise.resolve();
  }
}

class FakeDatabase {
                                                       
  committed = false;
  readonly transactions: Transaction[] = [];

  async transaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> {
    const transaction = fakeTransaction();
    this.transactions.push(transaction);
    const answer = await work(transaction);
    this.committed = true;
    return answer;
  }
}

                                                                                         
function fakeTransaction(): Transaction {
  return {
    query: () => Promise.resolve({ rows: [], rowCount: 0 }),
    transaction: <T>(work: (transaction: Transaction) => Promise<T>): Promise<T> =>
      work(fakeTransaction()),
  };
}

describe('the provider event action', () => {
  let receipts: InMemoryReceipts;
  let effects: CountingEffect;
  let database: FakeDatabase;
  let alerts: CountingAlerts;
  let controller: WebhookController;

  beforeEach(() => {
    receipts = new InMemoryReceipts();
    effects = new CountingEffect();
    database = new FakeDatabase();
    alerts = new CountingAlerts();
    const action = new ProviderEventAction(database, receipts, effects, alerts);
    const verifier = new SignatureVerifier(WEBHOOK_SECRET, 300, CLOCK);
    controller = new WebhookController(verifier, action);
  });

  async function deliver(body: string, secret = WEBHOOK_SECRET): Promise<ProviderEventAnswer> {
    const header = signEvent(secret, nowSeconds(), body);
    const request = {
      headers: { 'stripe-signature': header },
      rawBody: Buffer.from(body, 'utf8'),
    };

    return controller.receive(request as never);
  }

  it('UT-SUB-04 records a first delivery once and answers it as a first delivery', async () => {
    const answer = await deliver('{"id":"evt_1","type":"checkout.session.completed"}');

    expect(answer).toEqual({
      received: true,
      eventId: 'evt_1',
      outcome: 'ignored',
      duplicate: false,
    });
    expect(receipts.rows).toHaveLength(1);

    const row = receipts.rows[0];
    expect(row?.provider).toBe('stripe');
    expect(row?.providerEventId).toBe('evt_1');
    expect(row?.eventType).toBe('checkout.session.completed');
    expect(row?.signatureValid).toBe(true);
    expect(row?.outcome).toBe('ignored');
    expect(row?.payload).toEqual({ id: 'evt_1', type: 'checkout.session.completed' });
    expect(row?.receivedAt).toEqual(FIXED_MOMENT);
    expect(row?.attempts).toBe(1);
  });

  it('UT-SUB-04 recognises a repeat delivery as a duplicate and changes nothing', async () => {
    await deliver('{"id":"evt_1","type":"checkout.session.completed"}');
    const first = receipts.rows[0];

    const answer = await deliver('{"id":"evt_1","type":"checkout.session.completed"}');

    expect(answer.outcome).toBe('duplicate');
    expect(answer.duplicate).toBe(true);
    expect(receipts.rows).toHaveLength(1);
    expect(receipts.rows[0]?.outcome).toBe(first?.outcome);
    expect(effects.applied).toBe(1);
  });

  it('UT-SUB-04 changes nothing when the repeat carries another type and payload', async () => {
    await deliver('{"id":"evt_1","type":"checkout.session.completed"}');

    const answer = await deliver(
      '{"id":"evt_1","type":"customer.subscription.updated","amount":900}',
    );

    expect(answer.outcome).toBe('duplicate');
    expect(answer.duplicate).toBe(true);
    expect(receipts.rows).toHaveLength(1);
    expect(effects.applied).toBe(1);
  });

  it('UT-SUB-10 records an event of a type the service does not handle as ignored', async () => {
    const answer = await deliver('{"id":"evt_2","type":"invoice.payment_succeeded"}');

    expect(answer.outcome).toBe('ignored');
    expect(answer.duplicate).toBe(false);
    expect(receipts.rows[0]?.outcome).toBe('ignored');
    expect(effects.applied).toBe(1);
  });

  it('UT-SUB-10 records the receipt before the effect and marks it after', async () => {
    await deliver('{"id":"evt_3","type":"checkout.session.completed"}');

    const receiptId = receipts.rows[0]?.id ?? '';
    expect(receipts.calls[0]).toBe('record');
    expect(effects.calls).toEqual(['apply:evt_3']);
    expect(receipts.calls[1]).toBe(`markProcessed:${receiptId}`);
  });

  it('UT-SUB-10 answers with the outcome the effect really produced', async () => {
    effects.outcome = 'applied';

    const answer = await deliver('{"id":"evt_3d","type":"checkout.session.completed"}');

    expect(answer.outcome).toBe('applied');
    expect(receipts.rows[0]?.outcome).toBe('applied');
  });

  it('UT-SUB-10 writes the effect inside one unit of work', async () => {
    await deliver('{"id":"evt_3b","type":"checkout.session.completed"}');

    expect(effects.transactions).toEqual([database.transactions[0]]);
  });

  it('UT-SUB-11 leaves a record of an attempt that failed and tries it again', async () => {
    effects.failure = new Error('the effect could not be applied.');

    await expect(deliver('{"id":"evt_6","type":"checkout.session.completed"}')).rejects.toThrow(
      'the effect could not be applied.',
    );

    expect(receipts.rows).toHaveLength(1);
    expect(receipts.rows[0]?.outcome).toBe('rejected');
    expect(receipts.rows[0]?.attempts).toBe(1);

    effects.failure = null;
    const answer = await deliver('{"id":"evt_6","type":"checkout.session.completed"}');

    expect(answer.outcome).toBe('ignored');
    expect(receipts.rows[0]?.attempts).toBe(2);
    expect(effects.applied).toBe(2);
  });

  it('UT-SUB-11 dead-letters an event that keeps failing and tells an operator', async () => {
    effects.failure = new Error('the effect could not be applied.');

    for (let attempt = 1; attempt <= MAX_PROVIDER_EVENT_ATTEMPTS - 1; attempt += 1) {
      await expect(deliver('{"id":"evt_7","type":"checkout.session.completed"}')).rejects.toThrow(
        'the effect could not be applied.',
      );
    }

    const answer = await deliver('{"id":"evt_7","type":"checkout.session.completed"}');

    console.log('the dead-lettered answer', answer, alerts.raised);

    expect(answer.outcome).toBe('rejected');
    expect(receipts.rows[0]?.deadLetteredAt).toEqual(FIXED_MOMENT);
    expect(alerts.raised).toHaveLength(1);
    expect(alerts.raised[0]?.eventId).toBe('evt_7');
  });

  it('UT-SUB-11 reads the instant the provider says the event happened', async () => {
    await deliver('{"id":"evt_8","type":"checkout.session.completed","created":1775044800}');

    expect(receipts.rows[0]?.payload).toMatchObject({ created: 1775044800 });
  });

  it('UT-SUB-10 refuses an event with no identifier and records nothing', async () => {
    await expect(deliver('{"type":"checkout.session.completed"}')).rejects.toThrow(ServiceError);
    await expect(deliver('{"type":"checkout.session.completed"}')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });

    expect(receipts.rows).toHaveLength(0);
    expect(effects.applied).toBe(0);
  });

  it('UT-SUB-10 refuses an event with no type and records nothing', async () => {
    await expect(deliver('{"id":"evt_4"}')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    expect(receipts.rows).toHaveLength(0);
    expect(effects.applied).toBe(0);
  });

  it('UT-SUB-10 never classifies an event whose verification failed', async () => {
    await expect(
      deliver(
        '{"id":"evt_5","type":"checkout.session.completed"}',
        'meterline-test-other-secret-0002',
      ),
    ).rejects.toMatchObject({ code: 'INVALID_SIGNATURE' });

    expect(receipts.rows).toHaveLength(0);
    expect(effects.applied).toBe(0);
    expect(database.committed).toBe(false);
  });
});
