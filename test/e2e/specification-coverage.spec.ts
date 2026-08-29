import { specificationCoverage } from '../../src/release/release-gate';

   
                                        
  
                                                                                           
                                                                
   

function catalogue(rows: readonly string[]): string {
  return [
    '| Requirement | Capability specification | Delivering increments | Proving test identifiers |',
    '|---|---|---|---|',
    ...rows,
  ].join('\n');
}

function specification(capability: string, requirements: readonly string[]): string {
  return [
    `## ${capability}`,
    '',
    '### Requirement: REQ-IDN-001',
    '',
    'The system SHALL register a tenant.',
    '',
    ...requirements.map(
      (requirement) => `### Requirement: ${requirement}\n\nThe system SHALL do the thing.\n`,
    ),
  ].join('\n');
}

const ROWS = ['|`REQ-IDN-001`|`identity-access`|CAP-021|UT-IDN-01|'];

describe('the specifications and the catalogue', () => {
  it('E2E-REL-13 passes when the two contracts hold the same requirements', () => {
    const coverage = specificationCoverage({
      catalogue: catalogue(ROWS),
      specifications: [
        { capability: 'identity-access', text: specification('identity-access', ['REQ-IDN-001']) },
      ],
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches).toEqual([]);
  });

  it('E2E-REL-13 reports a requirement the catalogue holds and the specification does not', () => {
    const coverage = specificationCoverage({
      catalogue: catalogue([...ROWS, '|`REQ-IDN-002`|`identity-access`|CAP-022|UT-IDN-02|']),
      specifications: [
        { capability: 'identity-access', text: specification('identity-access', ['REQ-IDN-001']) },
      ],
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches.join(' ')).toContain('REQ-IDN-002');
  });

  it('E2E-REL-13 reports a requirement the specification holds and the catalogue does not', () => {
    const coverage = specificationCoverage({
      catalogue: catalogue(ROWS),
      specifications: [
        {
          capability: 'identity-access',
          text: specification('identity-access', ['REQ-IDN-001', 'REQ-IDN-002']),
        },
      ],
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches.join(' ')).toContain('REQ-IDN-002');
  });

  it('E2E-REL-13 reports a capability whose numbers differ', () => {
    const coverage = specificationCoverage({
      catalogue: catalogue([...ROWS, '|`REQ-CST-001`|`cost-calculation`|CAP-030|UT-CST-01|']),
      specifications: [
        { capability: 'identity-access', text: specification('identity-access', ['REQ-IDN-001']) },
        {
          capability: 'cost-calculation',
          text: specification('cost-calculation', ['REQ-CST-001']),
        },
      ],
    });

    console.log('the mismatches', coverage.mismatches);

    expect(coverage.mismatches.join(' ')).toContain('cost-calculation');
  });
});
