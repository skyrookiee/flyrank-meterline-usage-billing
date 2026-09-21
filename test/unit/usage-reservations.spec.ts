import { UsageReservations } from '../../src/metering/usage-reservations';
import type { DatabaseClient } from '../../src/database/database-client';
import type { ReadLayer } from '../../src/database/read-layer';

   
                                             
  
                                                                                      
                                                                          
   

const NOW = new Date('2026-11-11T12:00:00.000Z');

function store(rows: readonly Record<string, unknown>[]) {
  const queries: { text: string; values: unknown[] }[] = [];
  const database = {
    query: (text: string, values: unknown[] = []) => {
      queries.push({ text, values });
      return Promise.resolve({ rows: [], rowCount: 1 });
    },
  } as unknown as Pick<DatabaseClient, 'query'>;
  const reads = {
    listScoped: () => Promise.resolve(rows),
  } as unknown as Pick<ReadLayer, 'listScoped'>;
  const clock = { now: () => NOW };
  const reservations = new UsageReservations(database, reads, clock, 120, 4_000);

  return { reservations, queries };
}

describe('the usage reservation store', () => {
  it('counts only the reservations whose expiry is still ahead', async () => {
    const { reservations } = store([
      {
        apiCall: 1,
        aiToken: 4_074,
        costNano: 6_022_200,
        expiresAt: new Date('2026-11-11T12:01:00.000Z'),
      },
      {
        apiCall: 1,
        aiToken: 500,
        costNano: 100,
        expiresAt: new Date('2026-11-11T11:59:00.000Z'),
      },
    ]);

    await expect(reservations.active('tenant-1', new Date('2026-11-01'))).resolves.toEqual({
      apiCall: 1,
      aiToken: 4_074,
      costNano: 6_022_200,
    });
  });

  it('holds a reservation with the request quantity and the expiry', async () => {
    const { reservations, queries } = store([]);

    await reservations.hold(
      'tenant-1',
      'key-1',
      { kind: 'ai_token', estimatedInputTokens: 74, reservedCostNano: 6_022_200 },
      new Date('2026-11-01'),
    );

    expect(queries[0]?.text).toContain('INSERT INTO usage_reservations');
    expect(queries[0]?.values.slice(0, 5)).toEqual(['tenant-1', 'key-1', 1, 4_074, 6_022_200]);
  });

  it('releases by the key and the tenant, and sweeps by expiry', async () => {
    const { reservations, queries } = store([]);

    await reservations.release('tenant-1', 'key-1');
    await reservations.sweepExpired();

    expect(queries[0]?.text).toContain('DELETE FROM usage_reservations');
    expect(queries[0]?.values).toEqual(['key-1', 'tenant-1']);
    expect(queries[1]?.text).toContain('expires_at <= $1');
    expect(queries[1]?.values).toEqual([NOW]);
  });
});
