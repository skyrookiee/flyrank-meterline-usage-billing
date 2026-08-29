import { coverageSummary } from '../../src/release/release-gate';

   
                        
  
                                                                                            
                                                                                             
                                 
   

function catalogue(rows: readonly string[], summary: readonly string[]): string {
  return [
    '| Requirement | Capability specification | Delivering increments | Proving test identifiers |',
    '|---|---|---|---|',
    ...rows,
    '',
    '### 6.1 By capability',
    '',
    '| Capability | Requirements | Increments that deliver it | Identifier families that prove it | Identifiers |',
    '| --- | --- | --- | --- | --- |',
    ...summary,
  ].join('\n');
}

const ROWS = [
  '|`REQ-IDN-001`|`identity-access`|CAP-021|UT-IDN-01|',
  '|`REQ-IDN-002`|`identity-access`|CAP-022|UT-IDN-02, E2E-IDN-01|',
];

const SUMMARY = ['|`identity-access`|2|CAP-021 – CAP-022 (2)|`IDN-`|3|'];

describe('the coverage summary', () => {
  it('E2E-REL-12 passes a summary that states the matrix numbers', () => {
    const summary = coverageSummary({ catalogue: catalogue(ROWS, SUMMARY) });

    console.log('the mismatches', summary.mismatches);

    expect(summary.mismatches).toEqual([]);
  });

  it('E2E-REL-12 reports a summary row whose identifier count disagrees', () => {
    const summary = coverageSummary({
      catalogue: catalogue(ROWS, ['|`identity-access`|2|CAP-021 – CAP-022 (2)|`IDN-`|7|']),
    });

    console.log('the mismatches', summary.mismatches);

    expect(summary.mismatches.join(' ')).toContain('identity-access');
    expect(summary.mismatches.join(' ')).toContain('7');
    expect(summary.mismatches.join(' ')).toContain('3');
  });

  it('E2E-REL-12 reports a summary row whose requirement count disagrees', () => {
    const summary = coverageSummary({
      catalogue: catalogue(ROWS, ['|`identity-access`|5|CAP-021 – CAP-022 (2)|`IDN-`|3|']),
    });

    console.log('the mismatches', summary.mismatches);

    expect(summary.mismatches.join(' ')).toContain('identity-access');
    expect(summary.mismatches.join(' ')).toContain('5');
  });

  it('E2E-REL-12 reports a capability the matrix holds and the summary does not', () => {
    const summary = coverageSummary({
      catalogue: catalogue(
        [...ROWS, '|`REQ-CST-001`|`cost-calculation`|CAP-030|UT-CST-01|'],
        SUMMARY,
      ),
    });

    console.log('the mismatches', summary.mismatches);

    expect(summary.mismatches.join(' ')).toContain('cost-calculation');
  });
});
