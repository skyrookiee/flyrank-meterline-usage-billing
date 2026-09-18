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

describe('the view of the statement', () => {
  it('UT-RPT-08 carries the lines and the corrections unchanged', () => {
    const report = body();
    const view = statementView(report);

    expect(view.lines).toEqual(report.lines);
    expect(view.corrections).toEqual(report.corrections);
  });

  it('UT-RPT-08 sums the lines and the corrections', () => {
    const view = statementView(body());

    console.log('the money', view.totals);

    expect(view.totals.linesNano).toBe(6_000_000);
    expect(view.totals.linesUsd).toBe('0.006000');
    expect(view.totals.correctionsNano).toBe(-2_000_000);
    expect(view.totals.correctionsUsd).toBe('-0.002000');
  });

  it('UT-RPT-08 states the total the body states', () => {
    const view = statementView(body());

    expect(view.totals.costNano).toBe(4_000_000);
    expect(view.totals.costUsd).toBe('0.004000');
    expect(view.totals.currency).toBe('USD');
  });

  it('UT-RPT-08 says what is left of each allowance', () => {
    const view = statementView(body());

    expect(view.dimensions.apiCall.remaining).toBe(997);
    expect(view.dimensions.apiCall.costUsd).toBe('0.006000');
    expect(view.dimensions.aiToken.remaining).toBe(100000);
  });

  it('UT-RPT-08 says what is left of an allowance that is gone', () => {
    const view = statementView(
      body({
        dimensions: {
          apiCall: {
            used: 1200,
            limit: 1000,
            remaining: -200,
            percentUsed: 120,
            costNano: 2_400_000,
            costUsd: '0.002400',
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
      }),
    );

    expect(view.dimensions.apiCall.remaining).toBe(-200);
  });

  it('UT-RPT-08 carries the period, the tenant, the plan and the prices', () => {
    const report = body();
    const view = statementView(report);

    expect(view.period).toEqual(report.period);
    expect(view.tenant).toEqual(report.tenant);
    expect(view.plan).toEqual(report.plan);
    expect(view.pricing).toEqual(report.pricing);
  });
});
