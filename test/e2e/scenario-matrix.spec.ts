import { scenarioMatrix } from '../../src/release/release-gate';

   
                       
  
                                                                                               
                                                                                    
   

function strategy(inventory: readonly [string, string][], matrix: readonly string[]): string {
  return [
    '| Identifier | Increment | What it proves |',
    '| --- | --- | --- |',
    ...inventory.map(
      ([identifier, increment]) => `| \`${identifier}\` | ${increment} | Something. |`,
    ),
    '',
    '## 4. The scenario matrix',
    '',
    '| Journey | Maturity level | What it demonstrates | Requirements it exercises | Identifiers |',
    '| --- | --- | --- | --- | --- |',
    ...matrix.map((journey) => `| ${journey} | 0 | Something. | \`REQ-IDN-001\` | ${journey} |`),
  ].join('\n');
}

describe('the scenario matrix', () => {
  it('E2E-REL-23 passes when every claimed identifier is named', () => {
    const matrix = scenarioMatrix({
      strategy: strategy(
        [
          ['UT-IDN-01', 'CAP-021'],
          ['UT-IDN-02', 'CAP-022'],
          ['E2E-IDN-01', 'CAP-023'],
        ],
        ['`UT-IDN-01` … `UT-IDN-02`', '`E2E-IDN-01`'],
      ),
    });

    console.log('the mismatches', matrix.mismatches);

    expect(matrix.mismatches).toEqual([]);
  });

  it('E2E-REL-23 reports a claimed identifier the matrix does not name', () => {
    const matrix = scenarioMatrix({
      strategy: strategy(
        [
          ['UT-IDN-01', 'CAP-021'],
          ['UT-IDN-02', 'CAP-022'],
        ],
        ['`UT-IDN-01`'],
      ),
    });

    console.log('the mismatches', matrix.mismatches);

    expect(matrix.mismatches.join(' ')).toContain('UT-IDN-02');
  });

  it('E2E-REL-24 reports an identifier the matrix names that no increment claims', () => {
    const matrix = scenarioMatrix({
      strategy: strategy([['UT-IDN-01', 'CAP-021']], ['`UT-IDN-01` … `UT-IDN-03`']),
    });

    console.log('the mismatches', matrix.mismatches);

    expect(matrix.mismatches.join(' ')).toContain('UT-IDN-02');
    expect(matrix.mismatches.join(' ')).toContain('UT-IDN-03');
  });
});
