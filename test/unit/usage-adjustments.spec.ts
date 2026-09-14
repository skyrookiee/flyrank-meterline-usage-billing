import { adjustmentRows } from '../../src/metering/usage-adjustments';
import type { UsageAdjustment } from '../../src/metering/usage-adjustments';
import { UsageRollupJob } from '../../src/jobs/usage-rollup';
import type { RollupRow } from '../../src/jobs/usage-rollup';
import type { DimensionUsage } from '../../src/metering/usage-ledger';

   
                                       
  
                                                                                          
                                                                                            
                                                                                          
                                                           
   

const TENANT = '11111111-1111-4111-8111-111111111111';

const PERIOD = {
  start: new Date('2026-10-01T00:00:00.000Z'),
  end: new Date('2026-11-01T00:00:00.000Z'),
};

function correction(
  quantityDelta: number,
  costNanoDelta: number,
  dimension = 'api_call',
): UsageAdjustment {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    eventId: '22222222-2222-4222-8222-222222222222',
    dimension,
    periodStart: PERIOD.start,
    quantityDelta,
    costNanoDelta,
    reason: 'the request was billed twice',
    createdAt: new Date('2026-10-05T00:00:00.000Z'),
  };
}

                                                                  
function row(dimension: string, quantity: number, costNano: number): DimensionUsage {
  return { dimension, quantity, costNano };
}

describe('the corrections as rows of usage', () => {
  it('UT-RPT-05 carries the change as a delta on the dimension it belongs to', () => {
    const rows = adjustmentRows([correction(-1, -2_000_000)]);

    expect(rows).toEqual([{ dimension: 'api_call', quantity: -1, costNano: -2_000_000 }]);
  });

  it('UT-RPT-05 carries a correction that adds as well as one that takes away', () => {
    const rows = adjustmentRows([correction(1, 2_000_000, 'ai_token')]);

    expect(rows).toEqual([{ dimension: 'ai_token', quantity: 1, costNano: 2_000_000 }]);
  });

  it('UT-RPT-05 carries no row for a period with no corrections', () => {
    expect(adjustmentRows([])).toEqual([]);
  });
});

describe('the materialisation of a period with corrections', () => {
  function jobOf(
    usage: readonly DimensionUsage[],
    corrections: readonly UsageAdjustment[],
  ): { job: UsageRollupJob; written: RollupRow[] } {
    const written: RollupRow[] = [];

    const job = new UsageRollupJob(
      {
        coverage: () => Promise.resolve([{ tenantId: TENANT, periods: [PERIOD] }]),
        write: (_tenantId: string, _period: typeof PERIOD, row: RollupRow) => {
          written.push(row);
          return Promise.resolve();
        },
      },
      {
        periodUsage: () => Promise.resolve([...usage]),
      },
      () => Promise.resolve(undefined),
      {
        ofPeriod: () => Promise.resolve([...corrections]),
      },
    );

    return { job, written };
  }

  it('UT-RPT-05 materialises the events and the corrections together', async () => {
    const { job, written } = jobOf([row('api_call', 3, 6_000_000)], [correction(-1, -2_000_000)]);

    await job.body();

    expect(written).toEqual([{ dimension: 'api_call', quantity: 2, costNano: 4_000_000 }]);
  });

  it('UT-RPT-05 materialises a period that has only corrections', async () => {
    const { job, written } = jobOf([], [correction(-1, -2_000_000)]);

    await job.body();

    expect(written).toEqual([{ dimension: 'api_call', quantity: -1, costNano: -2_000_000 }]);
  });

  it('UT-RPT-05 materialises the events alone when there are no corrections', async () => {
    const { job, written } = jobOf([row('api_call', 3, 6_000_000)], []);

    await job.body();

    expect(written).toEqual([{ dimension: 'api_call', quantity: 3, costNano: 6_000_000 }]);
  });
});
