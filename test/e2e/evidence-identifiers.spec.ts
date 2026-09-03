import { evidenceIdentifiers } from '../../src/release/release-gate';

   
                                                   
  
                                                                                              
                                                                                               
   

function evidence(blocks: readonly string[]): string {
  return [
    '# Evidence',
    '',
    '### REQ-OPS-001',
    '',
    '**Proof.**',
    '',
    '```',
    'npm run test:unit',
    '```',
    '',
    '**Observed by** `UT-OPS-01`.',
    ...blocks,
  ].join('\n');
}

const STRATEGY = [
  '| Identifier | Increment | What it proves |',
  '| --- | --- | --- |',
  '| `UT-OPS-01` | CAP-003 | Something. |',
  '| `UT-OPS-12` | CAP-003 | Something. |',
].join('\n');

describe('the identifiers the evidence file names', () => {
  it('E2E-REL-39 passes a block that names a test the suite holds', () => {
    const identifiers = evidenceIdentifiers({
      evidence: evidence([]),
      strategy: STRATEGY,
    });

    console.log('the mismatches', identifiers.mismatches);

    expect(identifiers.mismatches).toEqual([]);
  });

  it('E2E-REL-39 reports a block that names a test the suite does not hold', () => {
    const identifiers = evidenceIdentifiers({
      evidence: evidence([
        '### REQ-OPS-002',
        '',
        '**Proof.**',
        '',
        '```',
        'npm run test:unit',
        '```',
        '',
        '**Observed by** `UT-OPS-04`.',
      ]),
      strategy: STRATEGY,
    });

    console.log('the mismatches', identifiers.mismatches);

    expect(identifiers.mismatches.join(' ')).toContain('UT-OPS-04');
    expect(identifiers.mismatches.join(' ')).toContain('REQ-OPS-002');
  });
});
