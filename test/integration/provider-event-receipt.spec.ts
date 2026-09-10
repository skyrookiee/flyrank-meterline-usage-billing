import { join } from 'node:path';
import type { Clock } from '../../src/clock';
import { DatabaseClient } from '../../src/database/database-client';
import type { Transaction } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import type {
  ProviderEvent,
  ProviderEventOutcome,
} from '../../src/payments/provider-event-receipt';
import { ProviderEventReceipts } from '../../src/payments/provider-event-receipt';
import type { ProviderEventEffect } from '../../src/payments/provider-event-effects';
import { ProviderEventAction } from '../../src/payments/provider-event-action';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                             
  
                                                                                                
                                                                                              
                                                                                         
   

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const FIXED_MOMENT = new Date('2026-04-01T12:00:00.000Z');

const CLOCK: Clock = { now: () => FIXED_MOMENT };

                                                            
class CountingEffect implements ProviderEventEffect {
  applied = 0;
                                                                    
  failure: Error | null = null;
  readonly appliedTo: string[] = [];
  readonly transactions: Transaction[] = [];
                                             
  outcome: ProviderEventOutcome = 'ignored';

  apply(transaction: Transaction, event: ProviderEvent): Promise<ProviderEventOutcome> {
    this.transactions.push(transaction);
    if (this.failure !== null) {
      return Promise.reject(this.failure);
    }
    this.appliedTo.push(event.id);
    this.applied += 1;
    return Promise.resolve(this.outcome);
  }
}

interface ReceiptRow {
  readonly id: string;
  readonly provider: string;
  readonly provider_event_id: string;
  readonly event_type: string;
  readonly signature_valid: boolean;
  readonly outcome: string;
  readonly payload: Record<string, unknown>;
  readonly received_at: Date;
  readonly processed_at: Date | null;
}

describe('the provider event receipt', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let effects: CountingEffect;
  let action: ProviderEventAction;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

    effects = new CountingEffect();
    action = new ProviderEventAction(
      application,
      new ProviderEventReceipts(CLOCK, application),
      effects,
    );
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  beforeEach(() => {
    effects = new CountingEffect();
    action = new ProviderEventAction(
      application,
      new ProviderEventReceipts(CLOCK, application),
      effects,
    );
  });

  function bodyOf(eventId: string, type = 'checkout.session.completed'): string {
    return JSON.stringify({ id: eventId, type });
  }

  async function receipts(): Promise<ReceiptRow[]> {
    const answer = await application.query(
      `SELECT id, provider, provider_event_id, event_type, signature_valid, outcome, payload,
              received_at, processed_at
         FROM provider_events
        ORDER BY received_at, id`,
    );
    return answer.rows as unknown as ReceiptRow[];
  }

  async function receiptsOf(eventId: string): Promise<ReceiptRow[]> {
    return (await receipts()).filter((row) => row.provider_event_id === eventId);
  }

  it('IT-SUB-01 writes the receipt and the effect together', async () => {
    const answer = await action.receive(Buffer.from(bodyOf('evt_it_1'), 'utf8'));

    expect(answer.outcome).toBe('ignored');
    expect(answer.duplicate).toBe(false);

    const rows = await receiptsOf('evt_it_1');
    expect(rows).toHaveLength(1);

    const row = rows[0];
    expect(row?.provider).toBe('stripe');
    expect(row?.provider_event_id).toBe('evt_it_1');
    expect(row?.event_type).toBe('checkout.session.completed');
    expect(row?.signature_valid).toBe(true);
    expect(row?.outcome).toBe('ignored');
    expect(row?.payload).toEqual({ id: 'evt_it_1', type: 'checkout.session.completed' });
    expect(row?.received_at).toEqual(FIXED_MOMENT);
    expect(row?.processed_at).toEqual(FIXED_MOMENT);
    expect(effects.applied).toBe(1);
  });

  it('IT-SUB-01 leaves the row alone when the same event arrives again', async () => {
    await action.receive(Buffer.from(bodyOf('evt_it_2'), 'utf8'));
    const first = (await receiptsOf('evt_it_2'))[0];

    const answer = await action.receive(
      Buffer.from(
        JSON.stringify({ id: 'evt_it_2', type: 'customer.subscription.updated' }),
        'utf8',
      ),
    );

    expect(answer.outcome).toBe('duplicate');
    expect(answer.duplicate).toBe(true);

    const rows = await receiptsOf('evt_it_2');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(first);
    expect(effects.applied).toBe(1);
  });

  it('IT-SUB-03 leaves a record of an attempt that failed, and tries it again', async () => {
    effects.failure = new Error('the effect could not be applied.');

    await expect(action.receive(Buffer.from(bodyOf('evt_it_3'), 'utf8'))).rejects.toThrow(
      'the effect could not be applied.',
    );

                                                                                       
                                                                                        
                                
    const failed = await receiptsOf('evt_it_3');
    expect(failed).toHaveLength(1);
    expect(failed[0]?.outcome).toBe('rejected');

    effects.failure = null;
    const answer = await action.receive(Buffer.from(bodyOf('evt_it_3'), 'utf8'));

    expect(answer.outcome).toBe('ignored');
    expect(answer.duplicate).toBe(false);
    expect(effects.applied).toBe(1);
    expect(await receiptsOf('evt_it_3')).toHaveLength(1);
  });

  it('IT-SUB-03 applies one delivery of two that arrive at the same moment', async () => {
    const body = Buffer.from(bodyOf('evt_it_4'), 'utf8');

    const answers = await Promise.all([action.receive(body), action.receive(body)]);

    const outcomes = answers.map((answer) => answer.outcome).sort();
    expect(outcomes).toEqual(['duplicate', 'ignored']);

    const rows = await receiptsOf('evt_it_4');
    expect(rows).toHaveLength(1);
    expect(effects.applied).toBe(1);
    expect(effects.appliedTo).toEqual(['evt_it_4']);
  });
});
