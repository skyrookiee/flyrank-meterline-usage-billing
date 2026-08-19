import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { buildApiCallEvent, snapshotOf } from '../../src/metering/usage-ledger';

   
                                      
  
                                                                                            
                                                                                              
            
   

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

describe('the event built for an API call', () => {
  it('carries the API-call dimension, the API-call type, one call and the internal provider', () => {
    const event = buildApiCallEvent({ pricingVersion: 'v1', metadata: null, period: PERIOD });

    expect(event.usageDimension).toBe('api_call');
    expect(event.usageType).toBe('api_call');
    expect(event.quantity).toBe(1);
    expect(event.provider).toBe('internal');
    expect(event.providerRequestId).toBeNull();
  });

  it('carries the pricing version it was given', () => {
    const event = buildApiCallEvent({ pricingVersion: 'v1', metadata: null, period: PERIOD });

    expect(event.pricingVersion).toBe('v1');
  });

  it('carries the metadata when one was supplied and nothing when none was', () => {
    const withMetadata = buildApiCallEvent({
      pricingVersion: 'v1',
      metadata: { source: 'batch' },
      period: PERIOD,
    });
    const without = buildApiCallEvent({ pricingVersion: 'v1', metadata: null, period: PERIOD });

    expect(withMetadata.usageDetail).toEqual({ source: 'batch' });
    expect(without.usageDetail).toBeNull();
  });

  it('carries the period of the subscription rather than the calendar month', () => {
    const event = buildApiCallEvent({ pricingVersion: 'v1', metadata: null, period: PERIOD });

    expect(event.periodStart).toBe(PERIOD.start);
    expect(event.periodEnd).toBe(PERIOD.end);
    expect(event.periodStart.getTime()).toBeLessThan(event.periodEnd.getTime());
    expect(event.periodStart.getUTCDate()).toBe(15);
  });
});

describe('the response stored with an event', () => {
  it('is the serialised response the first caller received', () => {
    expect(snapshotOf(RESPONSE)).toBe(
      '{"usageEvent":{"id":"11111111-1111-4111-8111-111111111111","createdAt":"2026-10-27T09:00:00.000Z"},"usage":{"apiCall":{"used":1,"limit":1000,"remaining":999}}}',
    );
  });

  it('round-trips exactly', () => {
    expect(JSON.parse(snapshotOf(RESPONSE))).toEqual(RESPONSE);
  });

  it('keeps the event identifier and the creation instant the response was built with', () => {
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

  it('is different for two different callers', () => {
    const first = snapshotOf({ usageEvent: { id: 'event-1' } });
    const second = snapshotOf({ usageEvent: { id: 'event-2' } });

    expect(first).not.toBe(second);
  });
});

describe('what the service offers for a recorded event', () => {
  it('offers no path that changes one', () => {
    const changing = sourceFiles(SOURCE_ROOT).filter((file) =>
      /update\s+usage_events|delete\s+from\s+usage_events/i.test(readFileSync(file, 'utf8')),
    );

    expect(changing.map(nameOf)).toEqual([]);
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
