import { matrixCoverage } from '../../src/release/release-gate';

   
                           
  
                                                                                           
                                                                                            
                                                                                            
                              
   

function catalogue(blocks: readonly string[], rows: readonly string[]): string {
  return [
    '| Requirement | Statement | Class |',
    '| --- | --- | --- |',
    ...blocks.map((block) => `| \`${block}\` | A statement. | Explicit |`),
    '',
    '| Requirement | Capability specification | Delivering increments | Proving test identifiers |',
    '| --- | --- | --- | --- |',
    ...rows,
  ].join('\n');
}

function strategy(rows: readonly [string, string][]): string {
  return [
    '| Identifier | Increment | What it proves |',
    '| --- | --- | --- |',
    ...rows.map(([identifier, increment]) => `| \`${identifier}\` | ${increment} | Something. |`),
  ].join('\n');
}

const BLOCKS = ['REQ-IDN-001', 'REQ-IDN-002'];

const INVENTORY: readonly [string, string][] = [
  ['UT-IDN-01', 'CAP-021'],
  ['UT-IDN-02', 'CAP-023'],
  ['E2E-IDN-01', 'CAP-023'],
  ['E2E-REL-03', '—'],
];

const OWNERSHIP = { 'CAP-021': ['REQ-IDN-001'], 'CAP-023': ['REQ-IDN-002'] };

                                                                                             
                                                             
const UNKNOWN = `UT-IDN-${'9'}9`;

const HONEST_ROWS = [
  '|`REQ-IDN-001`|`identity-access`|CAP-021|UT-IDN-01|',
  '|`REQ-IDN-002`|`identity-access`|CAP-023|UT-IDN-02, E2E-IDN-01|',
];

describe('the traceability matrix', () => {
  it('E2E-REL-10 passes a matrix that is the derivation', () => {
    const coverage = matrixCoverage({
      catalogue: catalogue(BLOCKS, HONEST_ROWS),
      strategy: strategy(INVENTORY),
      ownership: OWNERSHIP,
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.rows).toBe(2);
    expect(coverage.mismatches).toEqual([]);
  });

  it('E2E-REL-10 reports a row that omits an identifier its increment mints', () => {
    const coverage = matrixCoverage({
      catalogue: catalogue(BLOCKS, [
        '|`REQ-IDN-001`|`identity-access`|CAP-021|',
        '|`REQ-IDN-002`|`identity-access`|CAP-023|UT-IDN-02, E2E-IDN-01|',
      ]),
      strategy: strategy(INVENTORY),
      ownership: OWNERSHIP,
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches.join(' ')).toContain('REQ-IDN-001');
    expect(coverage.mismatches.join(' ')).toContain('UT-IDN-01');
  });

  it('E2E-REL-10 reports a row that names an identifier another increment mints', () => {
    const coverage = matrixCoverage({
      catalogue: catalogue(BLOCKS, [
        '|`REQ-IDN-001`|`identity-access`|CAP-021|UT-IDN-01, E2E-IDN-01|',
        '|`REQ-IDN-002`|`identity-access`|CAP-023|UT-IDN-02, E2E-IDN-01|',
      ]),
      strategy: strategy(INVENTORY),
      ownership: OWNERSHIP,
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches.join(' ')).toContain('REQ-IDN-001');
    expect(coverage.mismatches.join(' ')).toContain('E2E-IDN-01');
  });

  it('E2E-REL-10 reports a row that names a reserved and unminted identifier', () => {
    const coverage = matrixCoverage({
      catalogue: catalogue(BLOCKS, [
        '|`REQ-IDN-001`|`identity-access`|CAP-021|UT-IDN-01, E2E-REL-03|',
        '|`REQ-IDN-002`|`identity-access`|CAP-023|UT-IDN-02, E2E-IDN-01|',
      ]),
      strategy: strategy(INVENTORY),
      ownership: OWNERSHIP,
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches.join(' ')).toContain('E2E-REL-03');
  });

  it('E2E-REL-10 reports a requirement the matrix does not hold', () => {
    const coverage = matrixCoverage({
      catalogue: catalogue(BLOCKS, ['|`REQ-IDN-001`|`identity-access`|CAP-021|UT-IDN-01|']),
      strategy: strategy(INVENTORY),
      ownership: OWNERSHIP,
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches.join(' ')).toContain('REQ-IDN-002');
  });

  it('E2E-REL-10 reports a requirement the matrix holds twice', () => {
    const coverage = matrixCoverage({
      catalogue: catalogue(BLOCKS, [
        ...HONEST_ROWS,
        '|`REQ-IDN-002`|`identity-access`|CAP-023|UT-IDN-02, E2E-IDN-01|',
      ]),
      strategy: strategy(INVENTORY),
      ownership: OWNERSHIP,
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches.join(' ')).toContain('REQ-IDN-002');
    expect(coverage.mismatches.join(' ')).toContain('twice');
  });

  it('E2E-REL-10 reports a requirement no increment delivers', () => {
    const coverage = matrixCoverage({
      catalogue: catalogue(BLOCKS, [
        '|`REQ-IDN-001`|`identity-access`|CAP-021|UT-IDN-01|',
        '|`REQ-IDN-002`|`identity-access`||UT-IDN-02, E2E-IDN-01|',
      ]),
      strategy: strategy(INVENTORY),
      ownership: OWNERSHIP,
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches.join(' ')).toContain('REQ-IDN-002');
  });

  it('E2E-REL-10 reports an identifier the inventory does not hold', () => {
    const coverage = matrixCoverage({
      catalogue: catalogue(BLOCKS, [
        '|`REQ-IDN-001`|`identity-access`|CAP-021|UT-IDN-01, ' + UNKNOWN + '|',
        '|`REQ-IDN-002`|`identity-access`|CAP-023|UT-IDN-02, E2E-IDN-01|',
      ]),
      strategy: strategy(INVENTORY),
      ownership: OWNERSHIP,
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches.join(' ')).toContain(UNKNOWN);
  });

  it('E2E-REL-10 accepts a row that names a cross-referenced increment', () => {
    const coverage = matrixCoverage({
      catalogue: catalogue(
        ['REQ-IDN-001', 'REQ-IDN-002'],
        [
          '|`REQ-IDN-001`|`identity-access`|CAP-021 †|UT-IDN-01|',
          '|`REQ-IDN-002`|`identity-access`|CAP-023|UT-IDN-02, E2E-IDN-01|',
        ],
      ),
      strategy: strategy(INVENTORY),
      ownership: { 'CAP-023': ['REQ-IDN-002'] },
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches).toEqual([]);
  });
});
