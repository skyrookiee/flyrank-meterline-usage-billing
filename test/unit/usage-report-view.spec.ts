import { daysOf, usageReportView } from '../../src/reporting/usage-report-view';
import type { ReportDay } from '../../src/reporting/usage-report-view';
import type { UsageReportBody } from '../../src/reporting/usage-report-types';

   
                                            
  
                                                                                        
                                                                                        
                                                                                       
        
   

const PERIOD = {
  start: '2026-11-01T00:00:00.000Z',
  end: '2026-12-01T00:00:00.000Z',
  code: '2026-11',
};

function body(overrides: Partial<UsageReportBody> = {}): UsageReportBody {
  return {
    schemaVersion: '2.0',
    documentType: 'usage-report',
    period: PERIOD,
    tenant: {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Northwind Robotics Ltd',
      currency: 'USD',
    },
    plan: { code: 'pro', name: 'Pro', pricingVersion: 'v1' },
    dimensions: {
      apiCall: {
        used: 3,
        limit: 1000,
        remaining: 997,
        percentUsed: 0.3,
        costNano: 6_000_000,
        costUsd: '0.006000',
        overageNano: 0,
        overageUsd: '0.000000',
      },
      aiToken: {
        used: 0,
        limit: 100000,
        remaining: 100000,
        percentUsed: 0,
        costNano: 0,
        costUsd: '0.000000',
        overageNano: 0,
        overageUsd: '0.000000',
      },
    },
    totals: {
      costNano: 6_000_000,
      costUsd: '0.006000',
      overageNano: 0,
      overageUsd: '0.000000',
      projectedNano: 12_000_000,
      projectedUsd: '0.012000',
      currency: 'USD',
    },
    budget: {
      limitNano: 500_000_000,
      limitUsd: '0.500000',
      usedNano: 0,
      usedUsd: '0.000000',
      remainingNano: 500_000_000,
      remainingUsd: '0.500000',
      percentUsed: 0,
    },
    links: {
      self: '/v1/usage?period=2026-11',
      events: '/v1/usage/events?limit=25',
      statement: '/v1/statements?period=2026-11',
      invoice: '/v1/invoices?period=2026-11',
    },
    generatedAt: '2026-11-30T12:00:00.000Z',
    totalCostNano: 6_000_000,
    totalCostUsd: '0.006000',
    overageCostNano: 0,
    overageCostUsd: '0.000000',
    projectedCostNano: 12_000_000,
    projectedCostUsd: '0.012000',
    aiCostBudget: {
      limitNano: 500_000_000,
      limitUsd: '0.500000',
      usedNano: 0,
      usedUsd: '0.000000',
      remainingNano: 500_000_000,
      remainingUsd: '0.500000',
      percentUsed: 0,
    },
    ...overrides,
  };
}

                          
function day(name: string, apiCall: number, cost: number): ReportDay {
  return {
    day: name,
    apiCallQuantity: apiCall,
    apiCallCostNano: cost,
    aiTokenQuantity: 0,
    aiTokenCostNano: 0,
    costNano: cost,
    costUsd: '0.002000',
  };
}

describe('the view of the usage report', () => {
  it('UT-RPT-06 carries the body figures, field for field', () => {
    const report = body();
    const view = usageReportView(report, []);

    console.log('the view', view.dimensions.apiCall);

    expect(view.schemaVersion).toBe(report.schemaVersion);
    expect(view.period).toEqual(report.period);
    expect(view.tenant).toEqual(report.tenant);
    expect(view.plan).toEqual(report.plan);
    expect(view.totals.costNano).toBe(report.totals.costNano);
    expect(view.totals.costUsd).toBe(report.totals.costUsd);
    expect(view.totals.overageNano).toBe(report.totals.overageNano);
    expect(view.budget).toEqual(report.budget);
    expect(view.links).toEqual(report.links);
  });

  it('UT-RPT-06 carries no projection, because a projection is a reading of the clock', () => {
    const view = usageReportView(body(), []);

                                                                                  
                                                                
    expect(view.totals).not.toHaveProperty('projectedNano');
    expect(view.totals).not.toHaveProperty('projectedUsd');
  });

  it('UT-RPT-06 carries no instant of its own, so that the document is a fact and not a reading', () => {
    const view = usageReportView(body(), []);

                                                                                        
                                                    
    expect(view).not.toHaveProperty('generatedAt');
    expect(view.period.start).toBe(PERIOD.start);
  });

  it('UT-RPT-06 computes no money of its own', () => {
    const report = body();
    const view = usageReportView(report, [day('2026-11-04', 3, 6_000_000)]);

    expect(view.totals.costNano).toBe(report.totals.costNano);
    expect(view.totals.costUsd).toBe(report.totals.costUsd);
    expect(view.dimensions.apiCall.costNano).toBe(report.dimensions.apiCall.costNano);
    expect(view.dimensions.apiCall.costUsd).toBe(report.dimensions.apiCall.costUsd);
  });

  it('UT-RPT-06 covers every day of the period, including the days with no usage', () => {
    const view = usageReportView(body(), [day('2026-11-04', 3, 6_000_000)]);

    console.log('the days', view.days.length, view.days.slice(0, 3));

    expect(view.days).toHaveLength(30);
    expect(view.days[0]?.day).toBe('2026-11-01');
    expect(view.days[29]?.day).toBe('2026-11-30');
    expect(view.days[3]?.day).toBe('2026-11-04');
  });

  it('UT-RPT-06 fills a day with no usage with a zero', () => {
    const view = usageReportView(body(), [day('2026-11-04', 3, 6_000_000)]);

    const quiet = view.days.find((entry) => entry.day === '2026-11-05');

    expect(quiet?.apiCallQuantity).toBe(0);
    expect(quiet?.costNano).toBe(0);
    expect(quiet?.costUsd).toBe('0.000000');
  });

  it('UT-RPT-06 gives each dimension the series of its own use', () => {
    const view = usageReportView(body(), [day('2026-11-04', 3, 6_000_000)]);

    expect(view.dimensions.apiCall.days).toHaveLength(30);
    expect(view.dimensions.apiCall.days[3]).toBe(3);
    expect(view.dimensions.apiCall.days.reduce((total, value) => total + value, 0)).toBe(3);
    expect(view.dimensions.aiToken.days.every((value) => value === 0)).toBe(true);
  });

  it('UT-RPT-06 answers with a view and not a division by zero when nothing was used', () => {
    const report = body({
      dimensions: {
        apiCall: {
          used: 0,
          limit: 0,
          remaining: 0,
          percentUsed: 0,
          costNano: 0,
          costUsd: '0.000000',
          overageNano: 0,
          overageUsd: '0.000000',
        },
        aiToken: {
          used: 0,
          limit: 0,
          remaining: 0,
          percentUsed: 0,
          costNano: 0,
          costUsd: '0.000000',
          overageNano: 0,
          overageUsd: '0.000000',
        },
      },
    });

    const view = usageReportView(report, []);

    expect(view.dimensions.apiCall.percentUsed).toBe(0);
    expect(view.dimensions.apiCall.days).toHaveLength(30);
  });

  it('UT-RPT-06 reads the days of a period it cannot', () => {
    expect(daysOf({ start: 'not a date', end: 'not a date either' })).toEqual([]);
    expect(daysOf({ start: '2026-12-01T00:00:00.000Z', end: '2026-11-01T00:00:00.000Z' })).toEqual(
      [],
    );
  });
});
