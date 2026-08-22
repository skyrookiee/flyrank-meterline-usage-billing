import { materialisationOf, storedEquals } from '../../src/jobs/usage-rollup';
import type { DimensionUsage } from '../../src/metering/usage-ledger';
import { summarise } from '../../src/reporting/usage-report';

   
                                              
  
                                                                                              
                                                                                            
                                                                                              
                                                                 
   

                                                                  
function row(dimension: string, quantity: number, costNano: number): DimensionUsage {
  return { dimension, quantity, costNano };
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
