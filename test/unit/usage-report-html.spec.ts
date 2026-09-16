import { usageReportHtml } from '../../src/reporting/usage-report-html';
import { usageReportView } from '../../src/reporting/usage-report-view';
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

function page(days: readonly ReportDay[] = []): string {
  return usageReportHtml(usageReportView(body(), days));
}

describe('the usage report as a page', () => {
  it('is a whole document', () => {
    const html = page();

    console.log('the page', html.slice(0, 60));

    expect(html).toContain('<!doctype html>');
    expect(html).toContain('</html>');
    expect(html).not.toContain('<script');
  });

  it('says what it is and whose it is', () => {
    const html = page();

    expect(html).toContain('USAGE REPORT');
    expect(html).toContain('2026-11');
    expect(html).toContain('Northwind Robotics Ltd');
  });

  it('carries the figures of both dimensions', () => {
    const html = page();

    console.log('the figures', html.includes('128,400'), html.includes('8,123,400'));

    expect(html).toContain('128,400');
    expect(html).toContain('250,000');
    expect(html).toContain('121,600');
    expect(html).toContain('8,123,400');
    expect(html).toContain('10,000,000');
  });

  it('carries the money', () => {
    const html = page();

    expect(html).toContain('261.674040');
    expect(html).toContain('256.800000');
    expect(html).toContain('4.874040');
    expect(html).toContain('392.511060');
    expect(html).toContain('USD');
  });

  it('carries the month by day', () => {
    const html = page([day('2026-11-04', 3, 6_000_000), day('2026-11-05', 1, 2_000_000)]);

    console.log('the bars', html.includes('The month by day'));

    expect(html).toContain('The month by day');
    expect(html).toContain('2026-11-01');
    expect(html).toContain('2026-11-30');
  });

  it('draws the tallest day as the full height', () => {
    const html = page([day('2026-11-04', 3, 6_000_000), day('2026-11-05', 1, 2_000_000)]);

    expect(html).toContain('height:100%');
    expect(html).toContain('height:33%');
  });

  it('escapes a tenant whose name carries markup', () => {
    const html = usageReportHtml(
      usageReportView(
        body({
          tenant: {
            id: '11111111-1111-4111-8111-111111111111',
            name: '<script>x</script>',
            currency: 'USD',
          },
        }),
        [],
      ),
    );

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('draws the same page twice', () => {
    expect(page()).toBe(page());
  });
});
