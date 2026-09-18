import { statementCsv, statementFileName } from '../../src/reporting/statement-csv';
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

describe('the statement as a spreadsheet', () => {
  it('names every column in the header', () => {
    const rows = statementCsv(statementView(body())).trim().split('\r\n');

    console.log('the header', rows[0]);

    expect(rows[0]).toBe(
      'kind,event_id,created_at,dimension,quantity,cost_nano,cost_usd,pricing_version,reason',
    );
  });

  it('carries one row for a line and one for a correction', () => {
    const rows = statementCsv(statementView(body())).trim().split('\r\n');

    console.log('the rows', rows.length);

    expect(rows).toHaveLength(6);
    expect(rows[1]).toContain('line');
    expect(rows[1]).toContain('0.006000');
    expect(rows[2]).toContain('correction');
    expect(rows[2]).toContain('-0.002000');
    expect(rows[2]).toContain('the request was billed twice');
  });

  it('carries the totals at the foot', () => {
    const rows = statementCsv(statementView(body())).trim().split('\r\n');

    expect(rows[3]).toContain('lines');
    expect(rows[4]).toContain('corrections');
    expect(rows[5]).toContain('amount due');
    expect(rows[5]).toContain('0.004000');
  });

  it('makes a cell that a spreadsheet would execute into text', () => {
    const rows = statementCsv(
      statementView(
        body({
          corrections: [
            {
              eventId: '0f9a1b2c-3d4e-4f50-8a1b-2c3d4e5f6071',
              dimension: 'api_call',
              quantityDelta: -1,
              costNanoDelta: -2_000_000,
              costDeltaUsd: '-0.002000',
              reason: '=1+1',
            },
          ],
        }),
      ),
    )
      .trim()
      .split('\r\n');

    console.log('the row', rows[2]);

    expect(rows[2]).toContain("'=1+1");
  });

  it('ends with a newline and uses the spreadsheet line ending', () => {
    const file = statementCsv(statementView(body()));

    expect(file.endsWith('\r\n')).toBe(true);
    expect(file).toContain('\r\n');
  });

  it('names the file after the period', () => {
    console.log('the name', statementFileName(statementView(body())));

    expect(statementFileName(statementView(body()))).toBe('statement-2026-11.csv');
  });
});
