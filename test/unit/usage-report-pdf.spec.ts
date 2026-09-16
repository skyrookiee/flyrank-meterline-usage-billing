import { usageReportPdf } from '../../src/reporting/usage-report-pdf';
import { usageReportView } from '../../src/reporting/usage-report-view';
import type { ReportDay } from '../../src/reporting/usage-report-view';
import type { UsageReportBody } from '../../src/reporting/usage-report-types';
import { pagesOf } from '../helpers/pdf-text';

   
                              
  
                                                                                         
                                                                                        
                                                    
   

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
        used: 128400,
        limit: 250000,
        remaining: 121600,
        percentUsed: 51.4,
        costNano: 256800000000,
        costUsd: '256.800000',
        overageNano: 0,
        overageUsd: '0.000000',
      },
      aiToken: {
        used: 8123400,
        limit: 10000000,
        remaining: 1876600,
        percentUsed: 81.2,
        costNano: 4874040000,
        costUsd: '4.874040',
        overageNano: 0,
        overageUsd: '0.000000',
      },
    },
    totals: {
      costNano: 261674040000,
      costUsd: '261.674040',
      overageNano: 0,
      overageUsd: '0.000000',
      projectedNano: 392511060000,
      projectedUsd: '392.511060',
      currency: 'USD',
    },
    budget: {
      limitNano: 500000000000,
      limitUsd: '500.000000',
      usedNano: 4874040000,
      usedUsd: '4.874040',
      remainingNano: 495125960000,
      remainingUsd: '495.125960',
      percentUsed: 1,
    },
    links: {
      self: '/v1/usage?period=2026-11',
      events: '/v1/usage/events?limit=25',
      statement: '/v1/statements?period=2026-11',
      invoice: '/v1/invoices?period=2026-11',
    },
    generatedAt: '2026-11-20T12:00:00.000Z',
    totalCostNano: 261674040000,
    totalCostUsd: '261.674040',
    overageCostNano: 0,
    overageCostUsd: '0.000000',
    projectedCostNano: 392511060000,
    projectedCostUsd: '392.511060',
    aiCostBudget: {
      limitNano: 500000000000,
      limitUsd: '500.000000',
      usedNano: 4874040000,
      usedUsd: '4.874040',
      remainingNano: 495125960000,
      remainingUsd: '495.125960',
      percentUsed: 1,
    },
    ...overrides,
  };
}

                          
function day(name: string, cost: number): ReportDay {
  return {
    day: name,
    apiCallQuantity: 10,
    apiCallCostNano: cost,
    aiTokenQuantity: 0,
    aiTokenCostNano: 0,
    costNano: cost,
    costUsd: '0.002000',
  };
}

describe('the usage report as a file', () => {
  it('is a document', async () => {
    const bytes = await usageReportPdf(usageReportView(body(), []));

    console.log('the file', bytes.length, 'bytes');

    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it('carries the figures of both dimensions and the money', async () => {
    const pages = pagesOf(await usageReportPdf(usageReportView(body(), [])));

    console.log('the page', pages[0]?.text.slice(0, 200));

    expect(pages).toHaveLength(1);
    expect(pages[0]?.text).toContain('128,400');
    expect(pages[0]?.text).toContain('8,123,400');
    expect(pages[0]?.text).toContain('261.674040');
    expect(pages[0]?.text).toContain('USD');
  });

  it('carries the month by day', async () => {
    const pages = pagesOf(
      await usageReportPdf(usageReportView(body(), [day('2026-11-04', 6_000_000)])),
    );

    expect(pages[0]?.text).toContain('THE MONTH BY DAY');
    expect(pages[0]?.text).toContain('2026-11-01');
    expect(pages[0]?.text).toContain('2026-11-30');
  });

  it('carries the foot of every page', async () => {
    const pages = pagesOf(await usageReportPdf(usageReportView(body(), [])));

    expect(pages[0]?.text).toContain('Page 1 of 1');
    expect(pages[0]?.text).toContain('usage report');
  });

  it('renders the same bytes twice', async () => {
    const view = usageReportView(body(), [day('2026-11-04', 6_000_000)]);

    const first = await usageReportPdf(view);
    const second = await usageReportPdf(view);

    expect(first.equals(second)).toBe(true);
  });
});
