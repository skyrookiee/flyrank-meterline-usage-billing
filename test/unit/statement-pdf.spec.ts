import { statementPdf } from '../../src/reporting/statement-pdf';
import { statementView } from '../../src/reporting/statement-view';
import type { StatementBody } from '../../src/reporting/statement-types';
import { pagesOf } from '../helpers/pdf-text';

   
                           
  
                                                                                        
                                                                                  
   

const PERIOD = {
  start: '2026-11-01T00:00:00.000Z',
  end: '2026-12-01T00:00:00.000Z',
  code: '2026-11',
};

function body(lines = 1): StatementBody {
  const written = Array.from({ length: lines }, (_, index) => ({
    eventId: `0f9a1b2c-3d4e-4f50-8a1b-2c3d4e5f${String(index).padStart(4, '0')}`,
    dimension: 'api_call',
    quantity: 1,
    costNano: 2_000_000,
    costUsd: '0.002000',
    pricingVersion: 'v1',
    createdAt: `2026-11-${String((index % 28) + 1).padStart(2, '0')}T09:14:22.000Z`,
  }));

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
        used: lines,
        limit: 1000,
        percentUsed: 0.3,
        costNano: lines * 2_000_000,
        costUsd: '0.002000',
        remaining: 1000 - lines,
        overageNano: 0,
        overageUsd: '0.000000',
      },
      aiToken: {
        used: 0,
        limit: 100000,
        percentUsed: 0,
        costNano: 0,
        costUsd: '0.000000',
        remaining: 100000,
        overageNano: 0,
        overageUsd: '0.000000',
      },
    },
    lines: written,
    corrections: [
      {
        eventId: written[0]?.eventId ?? '',
        dimension: 'api_call',
        quantityDelta: -1,
        costNanoDelta: -2_000_000,
        costDeltaUsd: '-0.002000',
        reason: 'the request was billed twice',
      },
    ],
    hasMore: false,
    totals: {
      linesNano: lines * 2_000_000,
      linesUsd: '0.002000',
      correctionsNano: -2_000_000,
      correctionsUsd: '-0.002000',
      costNano: lines * 2_000_000 - 2_000_000,
      costUsd: '0.002000',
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
  };
}

describe('the statement as a file', () => {
  it('is a document', async () => {
    const bytes = await statementPdf(statementView(body()));

    console.log('the file', bytes.length, 'bytes');

    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it('carries the lines, the corrections and the money', async () => {
    const pages = pagesOf(await statementPdf(statementView(body())));

    console.log('the page', pages[0]?.text.slice(0, 200));

    expect(pages[0]?.text).toContain('STATEMENT');
    expect(pages[0]?.text).toContain('0f9a1b2c');
    expect(pages[0]?.text).toContain('CORRECTIONS');
    expect(pages[0]?.text).toContain('the request was billed twice');
    expect(pages[0]?.text).toContain('USD');
  });

  it('carries the foot of every page', async () => {
    const pages = pagesOf(await statementPdf(statementView(body())));

    expect(pages[0]?.text).toContain('Page 1 of 1');
    expect(pages[0]?.text).toContain('statement');
  });

  it('repeats the table header when the lines run over a page', async () => {
    const pages = pagesOf(await statementPdf(statementView(body(120))));

    console.log('the pages of a long statement', pages.length);

    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      expect(page.text).toContain('DATE');
      expect(page.text).toContain('AMOUNT');
    }
  });

  it('leaves no page carrying only a fragment of a table', async () => {
    const pages = pagesOf(await statementPdf(statementView(body(120))));

                                                                                        
                                                                                       
    for (const page of pages) {
      const columns = ['DATE', 'EVENT', 'DIMENSION', 'QTY', 'AMOUNT'].filter((name) =>
        page.text.includes(name),
      );

      console.log('the page', page.number, 'carries', columns.length, 'columns');

      expect(columns.length).not.toBe(1);
    }
  });

  it('keeps the totals with the lines and never splits them', async () => {
    const pages = pagesOf(await statementPdf(statementView(body(120))));

    const withTotals = pages.filter((page) => page.text.includes('Total'));

    console.log('the pages that carry the total', withTotals.length);

    expect(withTotals).toHaveLength(1);
    expect(withTotals[0]?.text).toContain('Lines');
    expect(withTotals[0]?.text).toContain('Corrections');
  });

  it('prints the prices in the figures a reader can read', async () => {
    const pages = pagesOf(await statementPdf(statementView(body())));

    console.log('the prices', pages[0]?.text.slice(-200));

    expect(pages[0]?.text).toContain('API call 0.002000');
    expect(pages[0]?.text).toContain('In nano-USD: 2000000');
  });

  it('keeps the totals with the lines and never splits them', async () => {
    const pages = pagesOf(await statementPdf(statementView(body(120))));

    const withTotals = pages.filter((page) => page.text.includes('Total'));

    console.log('the pages that carry the total', withTotals.length);

    expect(withTotals).toHaveLength(1);
    expect(withTotals[0]?.text).toContain('Lines');
    expect(withTotals[0]?.text).toContain('Corrections');
  });

  it('renders the same bytes twice', async () => {
    const view = statementView(body());

    const first = await statementPdf(view);
    const second = await statementPdf(view);

    expect(first.equals(second)).toBe(true);
  });
});
