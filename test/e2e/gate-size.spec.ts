import {
  GATES,
  REPOSITORY_CHECKS,
  gateSize,
  statedGateSize,
  testsReported,
} from '../../src/release/release-gate';

   
                                         
  
                                                                                            
                                                                                           
                                                                                            
                    
   

describe("the gate's size and the suite's size", () => {
  it('E2E-REL-09 derives the size of the gate from the gate lists', () => {
    const size = gateSize();

    console.log('the size of the gate', size);

    expect(size.commands).toBe(GATES.length);
    expect(size.repositoryChecks).toBe(REPOSITORY_CHECKS.length);
    expect(size.total).toBe(GATES.length + REPOSITORY_CHECKS.length);
  });

  it('E2E-REL-09 reports a document that states a different size', () => {
    const size = gateSize();

    const wrong = statedGateSize({
      documents: [
        {
          name: 'the readme',
          text: 'The release gate is green across its 18 checks — 12 commands and 6 repository checks.',
        },
      ],
      size,
      suites: 129,
    });

    console.log('the mismatches', wrong.mismatches);

    expect(wrong.mismatches.join(' ')).toContain('the readme');
    expect(wrong.mismatches.join(' ')).toContain('18 checks');
    expect(wrong.mismatches.join(' ')).toContain('6 repository checks');
  });

  it('E2E-REL-09 accepts a document that states the size it owns', () => {
    const size = gateSize();

    const counts = statedGateSize({
      documents: [
        {
          name: 'the readme',
          text: `The release gate is green across its ${size.total} checks — ${size.commands} commands and ${size.repositoryChecks} repository checks.`,
        },
        { name: 'the build log', text: 'The whole suite is 129 suites.' },
      ],
      size,
      suites: 129,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches).toEqual([]);
  });

  it('E2E-REL-09 reports a document that states a different number of suites', () => {
    const counts = statedGateSize({
      documents: [{ name: 'the build log', text: 'The whole suite is 123 suites and 1027 tests.' }],
      size: gateSize(),
      suites: 129,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches.join(' ')).toContain('the build log');
    expect(counts.mismatches.join(' ')).toContain('123 suites');
  });

  it('E2E-REL-09 reads the number of tests a run reported', () => {
    const output = [
      'PASS test/e2e/a.spec.ts',
      'Test Suites: 2 passed, 2 total',
      'Tests:       27 passed, 27 total, 27 skipped',
      'Snapshots:   0 total',
    ].join('\n');

    expect(testsReported(output)).toBe(27);
    expect(testsReported('no summary here')).toBeUndefined();
  });
});
