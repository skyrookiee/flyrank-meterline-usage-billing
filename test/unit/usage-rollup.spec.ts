import { materialisationOf, storedEquals, UsageRollupJob } from '../../src/jobs/usage-rollup';
import type { RollupRow } from '../../src/jobs/usage-rollup';
import type { RollupCoverage } from '../../src/jobs/rollup-store';
import type { DimensionUsage } from '../../src/metering/usage-ledger';
import { summarise } from '../../src/reporting/usage-report';
import type { PeriodBounds } from '../../src/reporting/usage-report';

   
                                              
  
                                                                                              
                                                                                            
                                                                                              
                                                                 
   

const PERIOD: PeriodBounds = {
  start: new Date('2026-10-01T00:00:00.000Z'),
  end: new Date('2026-11-01T00:00:00.000Z'),
};

const CURRENT: PeriodBounds = {
  start: new Date('2026-11-01T00:00:00.000Z'),
  end: new Date('2026-12-01T00:00:00.000Z'),
};

const TENANT = '11111111-1111-4111-8111-111111111111';

                                                                  
function row(dimension: string, quantity: number, costNano: number): DimensionUsage {
  return { dimension, quantity, costNano };
}

interface Run {
  readonly asked: Date[];
                                    
  readonly written: { tenantId: string; period: PeriodBounds; row: RollupRow }[];
}

function jobOf(
  coverage: readonly RollupCoverage[],
  usage: readonly DimensionUsage[],
  current: PeriodBounds | undefined,
  onWrite?: (written: number) => void,
): { job: UsageRollupJob; run: Run } {
  const run: {
    asked: Date[];
    written: { tenantId: string; period: PeriodBounds; row: RollupRow }[];
  } = { asked: [], written: [] };

  const job = new UsageRollupJob(
    {
      coverage: () => Promise.resolve([...coverage]),
      write: (tenantId: string, period: PeriodBounds, written: RollupRow) => {
        onWrite?.(run.written.length);
        run.written.push({ tenantId, period, row: written });
        return Promise.resolve();
      },
    },
    {
      periodUsage: (_tenantId: string, periodStart: Date) => {
        run.asked.push(periodStart);
        return Promise.resolve([...usage]);
      },
    },
    () => Promise.resolve(current),
  );

  return { job, run };
}

describe("the rollup's materialisation", () => {
  it('UT-RPT-04 materialises the values the report computes for the same rows', () => {
    const rows = [
      row('api_call', 1, 2_000_000),
      row('api_call', 1, 2_000_000),
      row('ai_token', 1_552, 667_200),
    ];

    const report = summarise(rows);

    expect(materialisationOf(rows)).toEqual([
      { dimension: 'api_call', quantity: report.apiCall.used, costNano: report.apiCall.costNano },
      { dimension: 'ai_token', quantity: report.aiToken.used, costNano: report.aiToken.costNano },
    ]);
    expect(report.apiCall).toEqual({ used: 2, costNano: 4_000_000 });
    expect(report.aiToken).toEqual({ used: 1_552, costNano: 667_200 });
  });

  it('UT-RPT-04 writes one row for a dimension, not one for each event', () => {
    const rows = [row('api_call', 1, 2_000_000), row('api_call', 1, 2_000_000)];

    expect(materialisationOf(rows)).toHaveLength(1);
  });

  it('UT-RPT-04 writes no row for a dimension with no committed events', () => {
    const rows = [row('api_call', 2, 4_000_000)];

    expect(materialisationOf(rows).map((written) => written.dimension)).toEqual(['api_call']);
  });

  it('UT-RPT-04 counts an absent row as zero when it compares', () => {
    const rows = [row('api_call', 2, 4_000_000)];

    expect(storedEquals(materialisationOf(rows), summarise(rows))).toBe(true);
    expect(storedEquals([], summarise([]))).toBe(true);
  });

  it('UT-RPT-04 refuses a stored row that disagrees with the report', () => {
    const rows = [row('api_call', 2, 4_000_000)];
    const stale = [{ dimension: 'api_call', quantity: 1, costNano: 2_000_000 }];

    expect(storedEquals(stale, summarise(rows))).toBe(false);
  });

  it('UT-RPT-04 refuses a stored row the report has no usage for', () => {
    const rows = [row('api_call', 2, 4_000_000)];
    const extra = [{ dimension: 'ai_token', quantity: 0, costNano: 0 }];

    expect(storedEquals(extra, summarise(rows))).toBe(false);
  });
});

describe('the rollup job', () => {
  it('materialises every tenant and period the coverage names', async () => {
    const { job, run } = jobOf(
      [{ tenantId: TENANT, periods: [PERIOD] }],
      [row('api_call', 2, 4_000_000)],
      undefined,
    );

    await job.body();

    expect(run.written).toEqual([
      {
        tenantId: TENANT,
        period: PERIOD,
        row: { dimension: 'api_call', quantity: 2, costNano: 4_000_000 },
      },
    ]);
  });

  it('covers the current period as well as the periods the events carry', async () => {
    const { job, run } = jobOf(
      [{ tenantId: TENANT, periods: [PERIOD] }],
      [row('api_call', 2, 4_000_000)],
      CURRENT,
    );

    await job.body();

    expect(run.asked).toEqual([PERIOD.start, CURRENT.start]);
  });

  it('covers the current period once, when the events already carry it', async () => {
    const { job, run } = jobOf(
      [{ tenantId: TENANT, periods: [CURRENT] }],
      [row('api_call', 2, 4_000_000)],
      CURRENT,
    );

    await job.body();

    expect(run.asked).toEqual([CURRENT.start]);
  });

  it('writes nothing for a tenant with no committed events', async () => {
    const { job, run } = jobOf([{ tenantId: TENANT, periods: [PERIOD] }], [], undefined);

    await job.body();

    expect(run.written).toEqual([]);
  });

  it('stops at the first failure and leaves the units that succeeded written', async () => {
    const { job, run } = jobOf(
      [{ tenantId: TENANT, periods: [PERIOD] }],
      [row('api_call', 2, 4_000_000), row('ai_token', 1, 500)],
      undefined,
      (written) => {
        if (written === 1) {
          throw new Error('the second materialisation failed');
        }
      },
    );

    await expect(job.body()).rejects.toThrow('the second materialisation failed');
    expect(run.written).toHaveLength(1);
  });
});
