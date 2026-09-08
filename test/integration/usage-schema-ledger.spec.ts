   
                                        
  
                                                                                      
                                                                                
   

import { DatabaseClient } from '../../src/database/database-client';
import { PERIOD_START, PERIOD_END } from './usage-schema-fixtures';
import {
  startSchemaFixture,
  stopSchemaFixture,
  wait,
  urlOf,
  migratedDatabase,
  refuses,
  insertTenant,
  insertEvent,
  eventInsert,
  clients,
} from './usage-schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
});

describe('the ledger', () => {
  it('records an event that says who was charged, for what and in which period', async () => {
    const client = await migratedDatabase('meterline_it_sch_05_a');
    const tenant = await insertTenant(client, 'acme');

    const event = await insertEvent(client, tenant, {
      idempotency_key: 'call-001',
      usage_dimension: 'ai_token',
      usage_type: 'ai_token',
      quantity: 1552,
      cost_nano: 667200,
      usage_detail: {
        inputTokens: 1240,
        cachedInputTokens: 640,
        outputTokens: 312,
        reasoningTokens: 118,
        reasoningReported: true,
      },
    });

    expect(event['tenant_id']).toBe(tenant);
    expect(event['usage_dimension']).toBe('ai_token');
    expect(event['quantity']).toBe(1552);
    expect(event['cost_nano']).toBe(667200);
    expect(event['pricing_version']).toBe('v1');
    expect(event['period_start']).toBeInstanceOf(Date);
    expect(event['period_end']).toBeInstanceOf(Date);
    expect(event['usage_detail']).toEqual({
      inputTokens: 1240,
      cachedInputTokens: 640,
      outputTokens: 312,
      reasoningTokens: 118,
      reasoningReported: true,
    });

    console.log('the recorded event', event);
  });

  it('refuses a second event for the same tenant and key', async () => {
    const client = await migratedDatabase('meterline_it_sch_05_b');
    const tenant = await insertTenant(client, 'acme');

    await insertEvent(client, tenant, { idempotency_key: 'call-001' });

    const refusal = await refuses(
      client,
      `INSERT INTO usage_events (tenant_id, idempotency_key, request_fingerprint, usage_dimension,
           usage_type, quantity, cost_nano, period_start, period_end, response_snapshot,
           provider, pricing_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        tenant,
        'call-001',
        'fingerprint-002',
        'api_call',
        'api_call',
        1,
        2000000,
        PERIOD_START,
        PERIOD_END,
        { answer: 'ok' },
        'stripe',
        'v1',
      ],
    );
    expect(refusal.code).toBe('23505');
    expect(refusal.constraint).toBe('usage_events_tenant_idempotency_key');

    const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
    expect(Number(remaining.rows[0]?.['total'])).toBe(1);
  });

  it('accepts the same key for a different tenant', async () => {
    const client = await migratedDatabase('meterline_it_sch_05_c');

    const first = await insertTenant(client, 'acme');
    const second = await insertTenant(client, 'another');
    await insertEvent(client, first, { idempotency_key: 'call-001' });
    await insertEvent(client, second, { idempotency_key: 'call-001' });

    const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
    expect(Number(remaining.rows[0]?.['total'])).toBe(2);
  });

  it('refuses a duplicated key even when two writers race for it', async () => {
    const client = await migratedDatabase('meterline_it_sch_05_d');
    const tenant = await insertTenant(client, 'acme');

    const other = new DatabaseClient({
      url: urlOf('meterline_it_sch_05_d'),
      maxConnections: 2,
      statementTimeoutMs: 30_000,
    });
    clients.push(other);

                                                                                         
    const first = client.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO usage_events (tenant_id, idempotency_key, request_fingerprint,
             usage_dimension, usage_type, quantity, cost_nano, period_start, period_end,
             response_snapshot, provider, pricing_version)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          tenant,
          'call-001',
          'fingerprint-001',
          'api_call',
          'api_call',
          1,
          2000000,
          PERIOD_START,
          PERIOD_END,
          { answer: 'ok' },
          'stripe',
          'v1',
        ],
      );
      await wait(300);
    });
    await wait(100);

    const refusal = await refuses(
      other,
      `INSERT INTO usage_events (tenant_id, idempotency_key, request_fingerprint,
           usage_dimension, usage_type, quantity, cost_nano, period_start, period_end,
           response_snapshot, provider, pricing_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        tenant,
        'call-001',
        'fingerprint-002',
        'api_call',
        'api_call',
        1,
        2000000,
        PERIOD_START,
        PERIOD_END,
        { answer: 'ok' },
        'stripe',
        'v1',
      ],
    );
    await first;

    expect(refusal.code).toBe('23505');
    expect(refusal.constraint).toBe('usage_events_tenant_idempotency_key');

    const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
    expect(Number(remaining.rows[0]?.['total'])).toBe(1);
    console.log('the race', { rows: 1, refused: refusal.constraint });
  });

  it('refuses impossible values', async () => {
    const client = await migratedDatabase('meterline_it_sch_05_e');
    const tenant = await insertTenant(client, 'acme');

    const quantity = await refuses(client, ...eventInsert(tenant, { quantity: -1 }));
    expect(quantity.code).toBe('23514');
    expect(quantity.constraint).toBe('usage_events_quantity_non_negative');

    const cost = await refuses(client, ...eventInsert(tenant, { cost_nano: -1 }));
    expect(cost.code).toBe('23514');
    expect(cost.constraint).toBe('usage_events_cost_non_negative');

    const period = await refuses(
      client,
      ...eventInsert(tenant, { period_start: PERIOD_END, period_end: PERIOD_START }),
    );
    expect(period.code).toBe('23514');
    expect(period.constraint).toBe('usage_events_period_valid');

    const key = await refuses(client, ...eventInsert(tenant, { idempotency_key: '' }));
    expect(key.code).toBe('23514');
    expect(key.constraint).toBe('usage_events_key_length');

    const long = await refuses(
      client,
      ...eventInsert(tenant, { idempotency_key: 'k'.repeat(256) }),
    );
    expect(long.constraint).toBe('usage_events_key_length');

    const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
    expect(Number(remaining.rows[0]?.['total'])).toBe(0);
  });

  it('accepts an event whose quantity and cost are both zero', async () => {
    const client = await migratedDatabase('meterline_it_sch_05_f');
    const tenant = await insertTenant(client, 'acme');

    await insertEvent(client, tenant, { quantity: 0, cost_nano: 0 });

    const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
    expect(Number(remaining.rows[0]?.['total'])).toBe(1);
  });

  it('refuses a token breakdown that disagrees with itself', async () => {
    const client = await migratedDatabase('meterline_it_sch_05_g');
    const tenant = await insertTenant(client, 'acme');

    const cached = await refuses(
      client,
      ...eventInsert(tenant, { usage_detail: { inputTokens: 100, cachedInputTokens: 200 } }),
    );
    expect(cached.code).toBe('23514');
    expect(cached.constraint).toBe('usage_events_token_detail_valid');

    const reasoning = await refuses(
      client,
      ...eventInsert(tenant, { usage_detail: { outputTokens: 100, reasoningTokens: 200 } }),
    );
    expect(reasoning.constraint).toBe('usage_events_token_detail_valid');

    const negative = await refuses(
      client,
      ...eventInsert(tenant, { usage_detail: { inputTokens: -5 } }),
    );
    expect(negative.code).toBe('23514');
    expect(negative.constraint).toBe('usage_events_token_detail_valid');

    const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
    expect(Number(remaining.rows[0]?.['total'])).toBe(0);
  });

  it('accepts a breakdown whose counts sit exactly on their limits', async () => {
    const client = await migratedDatabase('meterline_it_sch_05_h');
    const tenant = await insertTenant(client, 'acme');

    await insertEvent(client, tenant, {
      idempotency_key: 'call-001',
      usage_detail: { inputTokens: 100, cachedInputTokens: 100, outputTokens: 100 },
    });
                                                                                         
    await insertEvent(client, tenant, {
      idempotency_key: 'call-002',
      usage_detail: {
        inputTokens: 100,
        cachedInputTokens: 40,
        outputTokens: 100,
        reasoningReported: false,
      },
    });
                                                     
    await insertEvent(client, tenant, { idempotency_key: 'call-003', usage_detail: null });

    const remaining = await client.query('SELECT count(*) AS total FROM usage_events');
    expect(Number(remaining.rows[0]?.['total'])).toBe(3);
  });
});
