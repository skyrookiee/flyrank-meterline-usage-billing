import type { DimensionUsage } from '../../src/metering/usage-ledger';
import {
  budgetReport,
  dimensionReport,
  projectionOf,
  resolvePeriod,
  summarise,
} from '../../src/reporting/usage-report';
import type { PeriodBounds } from '../../src/reporting/usage-report';

   
                                                    
  
                                                                                           
                                                                                                
                                                                                            
                                                   
   

const CURRENT: PeriodBounds = {
  start: new Date('2026-10-01T00:00:00.000Z'),
  end: new Date('2026-11-01T00:00:00.000Z'),
};

const EARLIER: PeriodBounds = {
  start: new Date('2026-09-01T00:00:00.000Z'),
  end: new Date('2026-10-01T00:00:00.000Z'),
};

                                                                  
function row(dimension: string, quantity: number, costNano: number): DimensionUsage {
  return { dimension, quantity, costNano };
}

describe("the dimension's allowance", () => {
  it('UT-RPT-01 states the limit, the use and what is left of the allowance', () => {
    const report = dimensionReport(2, 1000, 4_000_000);

    expect(report.used).toBe(2);
    expect(report.limit).toBe(1000);
    expect(report.remaining).toBe(998);
    expect(report.costNano).toBe(4_000_000);
    expect(report.costUsd).toBe('0.004000');
  });

  it('UT-RPT-01 leaves the whole allowance when nothing was used', () => {
    const report = dimensionReport(0, 100_000, 0);

    expect(report.used).toBe(0);
    expect(report.remaining).toBe(100_000);
    expect(report.costNano).toBe(0);
    expect(report.costUsd).toBe('0.000000');
  });

  it('UT-RPT-01 publishes a negative remaining rather than clamping it', () => {
    const report = dimensionReport(2000, 1000, 4_000_000);

    expect(report.used).toBe(2000);
    expect(report.limit).toBe(1000);
    expect(report.remaining).toBe(-1000);
  });

  it('UT-RPT-01 publishes a negative budget that has been overspent', () => {
    const budget = budgetReport(500_000_000, 600_000_000);

    expect(budget.limitNano).toBe(500_000_000);
    expect(budget.usedNano).toBe(600_000_000);
    expect(budget.remainingNano).toBe(-100_000_000);
    expect(budget.remainingUsd).toBe('-0.100000');
  });

  it('UT-RPT-01 derives every decimal string from the integer beside it', () => {
    const report = dimensionReport(1, 1000, 2_000_000);
    const budget = budgetReport(500_000_000, 667_200);

    expect(report.costUsd).toBe('0.002000');
    expect(budget.limitUsd).toBe('0.500000');
    expect(budget.usedUsd).toBe('0.000667');
    expect(budget.remainingUsd).toBe('0.499333');
  });
});

describe('the aggregate of the committed rows', () => {
  it('UT-RPT-02 sums each dimension and the period as a whole', () => {
    const totals = summarise([
      row('api_call', 1, 2_000_000),
      row('api_call', 1, 2_000_000),
      row('ai_token', 1552, 667_200),
    ]);

    expect(totals.apiCall.used).toBe(2);
    expect(totals.apiCall.costNano).toBe(4_000_000);
    expect(totals.aiToken.used).toBe(1552);
    expect(totals.aiToken.costNano).toBe(667_200);
    expect(totals.totalCostNano).toBe(4_667_200);
  });

  it('UT-RPT-02 counts a dimension with no rows as nothing used', () => {
    const totals = summarise([row('api_call', 3, 6_000_000)]);

    expect(totals.apiCall.used).toBe(3);
    expect(totals.aiToken.used).toBe(0);
    expect(totals.aiToken.costNano).toBe(0);
    expect(totals.totalCostNano).toBe(6_000_000);
  });

  it('UT-RPT-02 counts no rows as nothing at all', () => {
    const totals = summarise([]);

    expect(totals.apiCall.used).toBe(0);
    expect(totals.aiToken.used).toBe(0);
    expect(totals.totalCostNano).toBe(0);
  });

  it('UT-RPT-02 charges the budget for the AI dimension alone', () => {
    const totals = summarise([row('api_call', 2, 4_000_000), row('ai_token', 1552, 667_200)]);

    expect(totals.totalCostNano).toBe(4_667_200);
    expect(totals.aiToken.costNano).toBe(667_200);
  });

  it('UT-RPT-02 produces whole numbers and never a fraction', () => {
    const totals = summarise([row('api_call', 1, 2_000_000), row('ai_token', 3, 1_500_000)]);

    const values = [
      totals.apiCall.used,
      totals.apiCall.costNano,
      totals.aiToken.used,
      totals.aiToken.costNano,
      totals.totalCostNano,
    ];

    for (const value of values) {
      expect(Number.isSafeInteger(value)).toBe(true);
    }
    expect(totals.totalCostNano).toBe(3_500_000);
  });
});

it('UT-CST-09 projects the cost of the period from the share that has passed', () => {
  const month = 30 * 24 * 60 * 60 * 1000;
  const half = month / 2;
  const quarter = Math.floor(month / 4);

  console.log('the projection', {
    half: projectionOf(82667200, month, half),
    quarter: projectionOf(82667200, month, quarter),
    noTime: projectionOf(82667200, month, 0),
    noUsage: projectionOf(0, month, half),
  });

                                                                                
  expect(projectionOf(82667200, month, half).projectedNano).toBe(165334400);
  expect(projectionOf(82667200, month, quarter).projectedNano).toBe(330668800);
                                                                                
  expect(projectionOf(82667200, month, 41)).toEqual({
    projectedNano: null,
    projectedUsd: null,
    basis: 'insufficient-elapsed',
    elapsedMs: 41,
    periodMs: month,
    floorMs: 3600000,
  });
                                                       
  expect(projectionOf(82667200, month, 0).projectedNano).toBeNull();
                                                                                              
  expect(projectionOf(0, month, half).projectedNano).toBe(0);
  expect(projectionOf(0, month, half).basis).toBe('no-usage');
  expect(Number.isSafeInteger(projectionOf(82667200, month, half).projectedNano)).toBe(true);
                                                                       
  expect(projectionOf(82667200, month, 3_600_000).projectedNano).toBe(826672000);
});

describe('the period a request names', () => {
  it('UT-RPT-03 resolves the current period when the request names none', () => {
    const resolution = resolvePeriod(undefined, CURRENT, [CURRENT, EARLIER]);

    expect(resolution).toEqual({ kind: 'resolved', period: CURRENT });
  });

  it('UT-RPT-03 resolves the current period when the request names it', () => {
    const resolution = resolvePeriod('current', CURRENT, [CURRENT, EARLIER]);

    expect(resolution).toEqual({ kind: 'resolved', period: CURRENT });
  });

  it('UT-RPT-03 resolves an earlier period the tenant holds', () => {
    const resolution = resolvePeriod('2026-09-01T00:00:00.000Z', CURRENT, [CURRENT, EARLIER]);

    expect(resolution).toEqual({ kind: 'resolved', period: EARLIER });
  });

  it('UT-RPT-03 refuses a value that is not a period start', () => {
    for (const value of ['last month', '2026-10-01', '2026-13-01T00:00:00.000Z', '', 42]) {
      expect(resolvePeriod(value, CURRENT, [CURRENT])).toEqual({ kind: 'invalid' });
    }
  });

  it('UT-RPT-03 does not find a period the tenant does not hold', () => {
    const resolution = resolvePeriod('2026-07-01T00:00:00.000Z', CURRENT, [CURRENT, EARLIER]);

    expect(resolution).toEqual({ kind: 'unknown' });
  });

  it('UT-RPT-03 reports nothing for a tenant with no subscription', () => {
    expect(resolvePeriod(undefined, undefined, [])).toEqual({ kind: 'unknown' });
    expect(resolvePeriod('current', undefined, [])).toEqual({ kind: 'unknown' });
  });
});
