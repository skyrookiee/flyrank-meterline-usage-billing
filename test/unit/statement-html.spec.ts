import { statementHtml } from '../../src/reporting/statement-html';
import { statementView } from '../../src/reporting/statement-view';
import type { StatementBody } from '../../src/reporting/statement-types';

   
                           
  
                                                                                         
                                                                                   
   

const PERIOD = {
  start: '2026-11-01T00:00:00.000Z',
  end: '2026-12-01T00:00:00.000Z',
  code: '2026-11',
};

function body(overrides: Partial<StatementBody> = {}): StatementBody {
  return {
    schemaVersion: '2.0',
    documentType: 'statement',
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
    lines: [
      {
        eventId: '0f9a1b2c-3d4e-4f50-8a1b-2c3d4e5f6071',
        dimension: 'api_call',
        quantity: 3,
        costNano: 6_000_000,
        costUsd: '0.006000',
        pricingVersion: 'v1',
        createdAt: '2026-11-01T09:14:22.000Z',
      },
    ],
    corrections: [
      {
        eventId: '0f9a1b2c-3d4e-4f50-8a1b-2c3d4e5f6071',
        dimension: 'api_call',
        quantityDelta: -1,
        costNanoDelta: -2_000_000,
        costDeltaUsd: '-0.002000',
        reason: 'the request was billed twice',
      },
    ],
    hasMore: false,
    totals: {
      linesNano: 6_000_000,
      linesUsd: '0.006000',
      correctionsNano: -2_000_000,
      correctionsUsd: '-0.002000',
      costNano: 4_000_000,
      costUsd: '0.004000',
      currency: 'USD',
    },
    pricing: {
      version: 'v1',
      apiCallNano: 2_000_000,
      freshInputTokenNano: 440_000,
      cachedInputTokenNano: 150_000,
      outputTokenNano: 873_333,
    },
    generatedAt: '2026-11-30T12:00:00.000Z',
    ...overrides,
  };
}

function page(report: StatementBody = body()): string {
  return statementHtml(statementView(report));
}

describe('the statement as a page', () => {
  it('is a whole document', () => {
    const html = page();

    console.log('the page', html.slice(0, 60));

    expect(html).toContain('<!doctype html>');
    expect(html).toContain('</html>');
    expect(html).not.toContain('<script');
  });

  it('says what it is and whose it is', () => {
    const html = page();

    expect(html).toContain('STATEMENT');
    expect(html).toContain('2026-11');
    expect(html).toContain('Northwind Robotics Ltd');
  });

  it('carries every line', () => {
    const html = page();

    console.log('the lines', html.includes('0f9a1b2c'));

    expect(html).toContain('0f9a1b2c');
    expect(html).toContain('api_call');
    expect(html).toContain('0.006000');
  });

  it('carries the corrections apart from the lines', () => {
    const html = page();

    expect(html).toContain('<h2>Corrections</h2>');
    expect(html).toContain('the request was billed twice');
    expect(html).toContain('-0.002000');
  });

  it('leaves the corrections section out when there are none', () => {
    const html = page(body({ corrections: [] }));

    expect(html).not.toContain('<h2>Corrections</h2>');
  });

  it('carries the sums that make the total', () => {
    const html = page();

    console.log('the money', html.includes('0.004000'));

    expect(html).toContain('0.006000');
    expect(html).toContain('-0.002000');
    expect(html).toContain('0.004000');
    expect(html).toContain('USD');
  });

  it('escapes a reason that carries markup', () => {
    const html = page(
      body({
        corrections: [
          {
            eventId: '0f9a1b2c-3d4e-4f50-8a1b-2c3d4e5f6071',
            dimension: 'api_call',
            quantityDelta: -1,
            costNanoDelta: -2_000_000,
            costDeltaUsd: '-0.002000',
            reason: '<script>x</script>',
          },
        ],
      }),
    );

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('draws the same page twice', () => {
    expect(page()).toBe(page());
  });
});
