import {
  identifierCounts,
  requirementCount,
  statedCounts,
  type ProjectFacts,
} from '../../src/release/release-gate';

   
                                  
  
                                                                                            
                                                                                         
                                                                                           
        
   

const FACTS: ProjectFacts = {
  increments: 89,
  levels: 10,
  requirements: 65,
  reservedIdentifiers: 223,
  claimedIdentifiers: 215,
  unmintedIdentifiers: 8,
  numberedDocuments: 30,
  incrementTickets: 89,
  days: 136.5,
};

                                                    
const HONEST = [
  'The project has 89 increments in 10 maturity levels, 65 requirements and 89 increment tickets.',
  'The inventory holds 223 reserved identifiers and 215 claimed identifiers, and 8 are reserved but unminted.',
  'The plan is at 136.5 ideal engineering days across 30 numbered documents.',
].join('\n');

describe('the counts the documents state', () => {
  it('E2E-REL-08 passes a document that states the counts it owns', () => {
    const counts = statedCounts({
      documents: [{ name: 'the readme', text: HONEST }],
      derived: FACTS,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches).toEqual([]);
  });

  it('E2E-REL-08 reports a document that states a different count', () => {
    const counts = statedCounts({
      documents: [
        { name: 'the readme', text: 'All 80 increments are built, committed and verified.' },
      ],
      derived: FACTS,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches).toHaveLength(1);
    expect(counts.mismatches[0]).toContain('the readme');
    expect(counts.mismatches[0]).toContain('80 increments');
    expect(counts.mismatches[0]).toContain('89');
  });

  it('E2E-REL-08 reports each kind of count it reads', () => {
    const counts = statedCounts({
      documents: [
        {
          name: 'the build log',
          text: [
            'The plan is at 127.0 ideal engineering days.',
            'The inventory holds 219 reserved identifiers and 211 claimed identifiers, and 5 are reserved but unminted.',
            'The specification suite is 22 numbered documents and 74 increment tickets.',
            'The project has 9 maturity levels, 60 requirements and 70 requirement blocks.',
            'Every one of the 40 ledger rows reads done.',
          ].join('\n'),
        },
      ],
      derived: FACTS,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches.join(' ')).toContain('127.0 ideal engineering days');
    expect(counts.mismatches.join(' ')).toContain('219 reserved identifiers');
    expect(counts.mismatches.join(' ')).toContain('211 claimed identifiers');
    expect(counts.mismatches.join(' ')).toContain('5 are reserved but unminted');
    expect(counts.mismatches.join(' ')).toContain('22 numbered documents');
    expect(counts.mismatches.join(' ')).toContain('74 increment tickets');
    expect(counts.mismatches.join(' ')).toContain('9 maturity levels');
    expect(counts.mismatches.join(' ')).toContain('60 requirements');
    expect(counts.mismatches.join(' ')).toContain('70 requirement blocks');
    expect(counts.mismatches.join(' ')).toContain('40 ledger rows');
  });

  it('E2E-REL-08 compares the effort as a number', () => {
    const counts = statedCounts({
      documents: [
        { name: 'the delivery plan', text: 'The plan is at 142.0 ideal engineering days.' },
      ],
      derived: { ...FACTS, days: 142 },
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches).toEqual([]);
  });

  it('E2E-REL-08 does not read the rows that record what an increment observed', () => {
    const counts = statedCounts({
      documents: [
        {
          name: 'the delivery ledger',
          text: [
            '| CAP-001 | A thing | 9 | done | CAP-002 | `abc1234` | the run passed 41 of 41 in 16 suites | none |',
            'The implementation phase is complete. All 89 increments are done.',
          ].join('\n'),
        },
      ],
      derived: FACTS,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches).toEqual([]);
  });

  it('E2E-REL-08 derives the requirement count from the catalogue', () => {
    const catalogue = [
      '| `REQ-IDN-001` | identity-access | CAP-015 | `UT-IDN-01` |',
      '| `REQ-IDN-002` | identity-access | CAP-015 | `UT-IDN-02` |',
      '| `REQ-MTR-001` | usage-metering | CAP-034 | `IT-MTR-01` |',
    ].join('\n');

    expect(requirementCount(catalogue)).toBe(3);
  });

  it('E2E-REL-08 derives the identifier counts from the inventory', () => {
    const strategy = [
      '| `UT-IDN-01` | CAP-015 | The password policy. |',
      '| `IT-MTR-01` | CAP-034 | The metering command. |',
      '| `E2E-REL-03` | — | Reserved and unminted. |',
    ].join('\n');

    expect(identifierCounts(strategy)).toEqual({ reserved: 3, claimed: 2, unminted: 1 });
  });
});
