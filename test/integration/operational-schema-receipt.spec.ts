   
                                              
  
                                                                                      
                                                                                
   

import { DatabaseClient } from '../../src/database/database-client';
import {
  startSchemaFixture,
  stopSchemaFixture,
  wait,
  urlOf,
  migratedDatabase,
  refuses,
  insertProviderEvent,
  clients,
} from './operational-schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
});

describe('the provider receipt', () => {
  it('records the provider’s identifier and the signature verdict verbatim', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_h');

    const receipt = await insertProviderEvent(client, {
      provider_event_id: 'evt_001',
      signature_valid: false,
      outcome: 'rejected',
    });

    expect(receipt['provider_event_id']).toBe('evt_001');
    expect(receipt['signature_valid']).toBe(false);
    expect(receipt['outcome']).toBe('rejected');
    expect(receipt['payload']).toEqual({ id: 'evt_001', type: 'customer.subscription.updated' });

    console.log('the receipt', receipt);
  });

  it('refuses a redelivered event', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_i');
    await insertProviderEvent(client, { provider_event_id: 'evt_001' });

    const refusal = await refuses(
      client,
      `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
           outcome, payload)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      ['stripe', 'evt_001', 'customer.subscription.updated', true, 'applied', { id: 'evt_001' }],
    );
    expect(refusal.code).toBe('23505');
    expect(refusal.constraint).toBe('provider_events_provider_event_id');
    console.log('the refusal', refusal.message);

    const remaining = await client.query('SELECT count(*) AS total FROM provider_events');
    expect(Number(remaining.rows[0]?.['total'])).toBe(1);
  });

  it('refuses a redelivered event that arrives while the first is still being applied', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_j');

    const other = new DatabaseClient({
      url: urlOf('meterline_it_sch_03_j'),
      maxConnections: 2,
      statementTimeoutMs: 30_000,
    });
    clients.push(other);

    const first = client.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
             outcome, payload)
           VALUES ($1, $2, $3, $4, $5, $6)`,
        ['stripe', 'evt_001', 'customer.subscription.updated', true, 'applied', { id: 'evt_001' }],
      );
      await wait(300);
    });
    await wait(100);

    const refusal = await refuses(
      other,
      `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
           outcome, payload)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      ['stripe', 'evt_001', 'customer.subscription.updated', true, 'applied', { id: 'evt_001' }],
    );
    await first;

    expect(refusal.code).toBe('23505');
    expect(refusal.constraint).toBe('provider_events_provider_event_id');

    const remaining = await client.query('SELECT count(*) AS total FROM provider_events');
    expect(Number(remaining.rows[0]?.['total'])).toBe(1);
  });

  it('refuses a provider outside the integrated set', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_k');

    const refusal = await refuses(
      client,
      `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
           outcome, payload)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      ['paypal', 'evt_001', 'customer.subscription.updated', true, 'applied', { id: 'evt_001' }],
    );
    expect(refusal.code).toBe('23514');
    expect(refusal.constraint).toBe('provider_events_provider_valid');

    const remaining = await client.query('SELECT count(*) AS total FROM provider_events');
    expect(Number(remaining.rows[0]?.['total'])).toBe(0);
  });

  it('refuses an outcome outside the closed set and accepts each of the four', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_l');

    const refusal = await refuses(
      client,
      `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
           outcome, payload)
         VALUES ($1, $2, $3, $4, $5, $6)`,
      ['stripe', 'evt_001', 'customer.subscription.updated', true, 'refused', { id: 'evt_001' }],
    );
    expect(refusal.code).toBe('22P02');
    expect(refusal.message).toContain('provider_event_outcome');
    expect(refusal.message).toContain('refused');

    for (const outcome of ['applied', 'duplicate', 'ignored', 'rejected']) {
      await insertProviderEvent(client, {
        provider_event_id: `evt_${outcome}`,
        outcome,
      });
    }

    const remaining = await client.query('SELECT count(*) AS total FROM provider_events');
    expect(Number(remaining.rows[0]?.['total'])).toBe(4);
  });
});
