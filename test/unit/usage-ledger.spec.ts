import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { ReadLayer } from '../../src/database/read-layer';
import { buildEvent, snapshotOf, UsageLedger } from '../../src/metering/usage-ledger';
import type { EventRequest } from '../../src/metering/usage-ledger';

   
                                      
  
                                                                                            
                                                                                              
            
   

const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

                                                                         
const PERIOD = {
  start: new Date('2026-10-15T00:00:00.000Z'),
  end: new Date('2026-11-15T00:00:00.000Z'),
};

const RESPONSE = {
  usageEvent: {
    id: '11111111-1111-4111-8111-111111111111',
    createdAt: '2026-10-27T09:00:00.000Z',
  },
  usage: { apiCall: { used: 1, limit: 1000, remaining: 999 } },
};

function requestOf(overrides: Partial<EventRequest> = {}): EventRequest {
  return {
    tenantId: '2b0d5a41-9d1f-4a1e-9d3a-0f1e2d3c4b5a',
    idempotencyKey: 'key-1',
    requestFingerprint: 'fingerprint-1',
    costNano: 2000000,
    pricingVersion: 'v1',
    dimension: 'api_call',
    quantity: 1,
    provider: 'internal',
    providerRequestId: null,
    usageDetail: null,
    ...overrides,
  };
}

describe('the event built for an API call', () => {
  it('UT-MTR-03 carries the API-call dimension, the API-call type, one call and the internal provider', () => {
    const event = buildEvent(requestOf(), PERIOD);

    expect(event.usageDimension).toBe('api_call');
    expect(event.usageType).toBe('api_call');
    expect(event.quantity).toBe(1);
    expect(event.provider).toBe('internal');
    expect(event.providerRequestId).toBeNull();
  });

  it('UT-MTR-03 carries the pricing version it was given', () => {
    const event = buildEvent(requestOf({ pricingVersion: 'v1' }), PERIOD);

    expect(event.pricingVersion).toBe('v1');
  });

  it('UT-MTR-03 carries the metadata when one was supplied and nothing when none was', () => {
    const withMetadata = buildEvent(requestOf({ usageDetail: { source: 'batch' } }), PERIOD);
    const without = buildEvent(requestOf(), PERIOD);

    expect(withMetadata.usageDetail).toEqual({ source: 'batch' });
    expect(without.usageDetail).toBeNull();
  });

  it('UT-MTR-03 carries the period of the subscription rather than the calendar month', () => {
    const event = buildEvent(requestOf(), PERIOD);

    expect(event.periodStart).toBe(PERIOD.start);
    expect(event.periodEnd).toBe(PERIOD.end);
    expect(event.periodStart.getTime()).toBeLessThan(event.periodEnd.getTime());
    expect(event.periodStart.getUTCDate()).toBe(15);
  });

  it('UT-MTR-03 carries the AI-token dimension and the values an AI request produced', () => {
    const event = buildEvent(
      requestOf({
        dimension: 'ai_token',
        quantity: 1552,
        provider: 'api.minimax.io',
        providerRequestId: 'resp-1',
        usageDetail: { inputTokens: 1240, cachedInputTokens: 640, outputTokens: 312 },
      }),
      PERIOD,
    );

    expect(event.usageDimension).toBe('ai_token');
    expect(event.usageType).toBe('ai_token');
    expect(event.quantity).toBe(1552);
    expect(event.provider).toBe('api.minimax.io');
    expect(event.providerRequestId).toBe('resp-1');
    expect(event.usageDetail).toEqual({
      inputTokens: 1240,
      cachedInputTokens: 640,
      outputTokens: 312,
    });
  });
});

describe('the response stored with an event', () => {
  it('UT-MTR-03 is the serialised response the first caller received', () => {
    expect(snapshotOf(RESPONSE)).toBe(
      '{"usageEvent":{"id":"11111111-1111-4111-8111-111111111111","createdAt":"2026-10-27T09:00:00.000Z"},"usage":{"apiCall":{"used":1,"limit":1000,"remaining":999}}}',
    );
  });

  it('UT-MTR-03 round-trips exactly', () => {
    expect(JSON.parse(snapshotOf(RESPONSE))).toEqual(RESPONSE);
  });

  it('UT-MTR-03 keeps the event identifier and the creation instant the response was built with', () => {
    const identity = {
      id: '11111111-1111-4111-8111-111111111111',
      createdAt: new Date('2026-10-27T09:00:00.000Z'),
    };
    const body = {
      usageEvent: { id: identity.id, createdAt: identity.createdAt.toISOString() },
    };
    const stored = JSON.parse(snapshotOf(body)) as typeof body;

    expect(stored.usageEvent.id).toBe(identity.id);
    expect(stored.usageEvent.createdAt).toBe(identity.createdAt.toISOString());
  });

  it('UT-MTR-03 is different for two different callers', () => {
    const first = snapshotOf({ usageEvent: { id: 'event-1' } });
    const second = snapshotOf({ usageEvent: { id: 'event-2' } });

    expect(first).not.toBe(second);
  });
});

describe('the committed usage of one dimension', () => {
  it("UT-QTA-06 reads the tenant's own rows, one dimension and one period, and nothing else", async () => {
    const statements: { text: string; values: readonly unknown[] }[] = [];
    const client = new DatabaseClient({
      url: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
      maxConnections: 1,
      statementTimeoutMs: 1000,
    });
    jest.spyOn(client, 'query').mockImplementation((text: string, values?: readonly unknown[]) => {
      statements.push({ text, values: values ?? [] });
      return Promise.resolve({ rows: [], rowCount: 0 });
    });
    const ledger = new UsageLedger(client, new ReadLayer(client), { now: () => PERIOD.start });

    await ledger.committedUsage('11111111-1111-4111-8111-111111111111', 'ai_token', PERIOD.start);

    expect(statements).toHaveLength(1);
    const [statement] = statements;
    expect(statement?.text).toContain('FROM usage_events WHERE tenant_id = $1');
    expect(statement?.text).toContain('AND usage_dimension = $2');
    expect(statement?.text).toContain('AND period_start = $3');
    expect(statement?.values).toEqual([
      '11111111-1111-4111-8111-111111111111',
      'ai_token',
      PERIOD.start,
    ]);
  });
});

describe('what the service offers for a recorded event', () => {
  it('UT-MTR-04 offers no path that changes one', () => {
    const changing = sourceFiles(SOURCE_ROOT).filter((file) =>
      /update\s+usage_events|delete\s+from\s+usage_events/i.test(readFileSync(file, 'utf8')),
    );

                                                                                        
                                                                                         
                                                                        
    expect(changing.map(nameOf)).toEqual(['jobs/retention-sweep.ts']);
  });

  it('UT-MTR-04 lets the database decide whether the row is new', () => {
    const ledger = readFileSync(join(SOURCE_ROOT, 'metering', 'usage-ledger.ts'), 'utf8');

    console.log('the insert the ledger writes', ledger.includes('ON CONFLICT'));

    expect(ledger).toContain('ON CONFLICT (tenant_id, idempotency_key) DO NOTHING');
  });
});

function sourceFiles(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      found.push(...sourceFiles(path));
    } else if (entry.endsWith('.ts')) {
      found.push(path);
    }
  }
  return found;
}

function nameOf(file: string): string {
  return relative(SOURCE_ROOT, file).split(sep).join('/');
}
