import { evidenceBlocks } from '../../src/release/release-gate';

   
                              
  
                                                                                            
                                                                                           
                                                             
   

function catalogue(requirements: readonly string[]): string {
  return [
    '| Requirement | Statement | Class |',
    '| --- | --- | --- |',
    ...requirements.map((requirement) => `| \`${requirement}\` | A statement. | Explicit |`),
    '',
    '| Requirement | Capability specification | Delivering increments | Proving test identifiers |',
    '|---|---|---|---|',
    ...requirements.map(
      (requirement) => `|\`${requirement}\`|\`identity-access\`|CAP-021|UT-IDN-01|`,
    ),
  ].join('\n');
}

function evidence(
  rows: readonly string[],
  counts: readonly [string, number, number, number][],
): string {
  return [
    '# EVIDENCE',
    '',
    '| Capability | Requirements | Verified | Pending |',
    '|---|---|---|---|',
    ...counts.map(
      ([capability, requirements, verified, pending]) =>
        `| ${capability} | ${requirements} | ${verified} | ${pending} |`,
    ),
    `| **Total** | **${counts.reduce((sum, row) => sum + row[1], 0)}** | **${counts.reduce((sum, row) => sum + row[2], 0)}** | **${counts.reduce((sum, row) => sum + row[3], 0)}** |`,
    '',
    ...rows,
  ].join('\n');
}

function block(requirement: string): string {
  return [
    `### ${requirement} · A title`,
    '',
    '**Proof:** the test that proves it.',
    '',
    '**Command:** `npm run test:unit`',
    '',
    '```text',
    'PASS unit test/unit/something.spec.ts',
    '```',
    '',
  ].join('\n');
}

const REQUIREMENTS = ['REQ-IDN-001', 'REQ-IDN-002'];

describe('the evidence file blocks', () => {
  it('E2E-REL-11 passes a file that holds one proof per requirement', () => {
    const blocks = evidenceBlocks({
      evidence: evidence(
        [block('REQ-IDN-001'), block('REQ-IDN-002')],
        [['identity-access', 2, 2, 0]],
      ),
      catalogue: catalogue(REQUIREMENTS),
    });

    console.log('the mismatches', blocks.mismatches);

    expect(blocks.blocks).toBe(2);
    expect(blocks.mismatches).toEqual([]);
  });

  it('E2E-REL-11 reports a requirement the file holds no block for', () => {
    const blocks = evidenceBlocks({
      evidence: evidence([block('REQ-IDN-001')], [['identity-access', 1, 1, 0]]),
      catalogue: catalogue(REQUIREMENTS),
    });

    console.log('the mismatches', blocks.mismatches);

    expect(blocks.mismatches.join(' ')).toContain('REQ-IDN-002');
  });

  it('E2E-REL-11 reports a block without a pasted output', () => {
    const without = [
      '### REQ-IDN-001 · A title',
      '',
      '**Proof:** the test that proves it.',
      '',
    ].join('\n');

    const blocks = evidenceBlocks({
      evidence: evidence([without, block('REQ-IDN-002')], [['identity-access', 2, 2, 0]]),
      catalogue: catalogue(REQUIREMENTS),
    });

    console.log('the mismatches', blocks.mismatches);

    expect(blocks.mismatches.join(' ')).toContain('REQ-IDN-001');
    expect(blocks.mismatches.join(' ')).toContain('output');
  });

  it('E2E-REL-11 reports a table that disagrees with the blocks', () => {
    const blocks = evidenceBlocks({
      evidence: evidence(
        [block('REQ-IDN-001'), block('REQ-IDN-002')],
        [['identity-access', 2, 1, 0]],
      ),
      catalogue: catalogue(REQUIREMENTS),
    });

    console.log('the mismatches', blocks.mismatches);

    expect(blocks.mismatches.join(' ')).toContain('identity-access');
    expect(blocks.mismatches.join(' ')).toContain('2');
  });

  it('E2E-REL-11 reports a block for a requirement the catalogue does not hold', () => {
    const blocks = evidenceBlocks({
      evidence: evidence(
        [block('REQ-IDN-001'), block('REQ-IDN-002'), block('REQ-IDN-003')],
        [['identity-access', 3, 3, 0]],
      ),
      catalogue: catalogue(REQUIREMENTS),
    });

    console.log('the mismatches', blocks.mismatches);

    expect(blocks.mismatches.join(' ')).toContain('REQ-IDN-003');
  });
});
