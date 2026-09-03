import { dependencyNames } from '../../src/release/release-gate';

   
                                      
  
                                                                                                
                                                                                      
   

                                                     
function ticket(increment: string, depends: string): string {
  return [
    `# ${increment} · A thing`,
    '',
    '## A. Ticket identity',
    '',
    `- **Increment ID:** ${increment}`,
    `- **Depends on:** ${depends}`,
  ].join('\n');
}

function plan(increments: readonly string[]): string {
  return [
    '### 5.1 Sprint 0 — A level',
    '',
    '  Increment   Title   Effort   Depends on  ',
    ' --- --- --- --- ',
    ...increments.map((increment) => `  ${increment}   A thing   1.0   CAP-001  `),
    '',
  ].join('\n');
}

const TICKETS = [
  { increment: 'CAP-001', text: ticket('CAP-001', 'nothing') },
  { increment: 'CAP-002', text: ticket('CAP-002', 'CAP-001') },
];

describe('the dependencies the tickets state', () => {
  it('E2E-REL-35 passes when every dependency names an increment that exists', () => {
    const dependencies = dependencyNames({
      tickets: TICKETS,
      plan: plan(['CAP-001', 'CAP-002']),
    });

    console.log('the mismatches', dependencies.mismatches);

    expect(dependencies.mismatches).toEqual([]);
  });

  it('E2E-REL-35 reports a dependency that names no increment', () => {
    const dependencies = dependencyNames({
      tickets: [...TICKETS, { increment: 'CAP-003', text: ticket('CAP-003', 'CAP-009') }],
      plan: plan(['CAP-001', 'CAP-002', 'CAP-003']),
    });

    console.log('the mismatches', dependencies.mismatches);

    expect(dependencies.mismatches.join(' ')).toContain('CAP-009');
  });

  it('E2E-REL-35 reports an increment the plan lists before one it depends on', () => {
    const dependencies = dependencyNames({
      tickets: TICKETS,
      plan: plan(['CAP-002', 'CAP-001']),
    });

    console.log('the mismatches', dependencies.mismatches);

    expect(dependencies.mismatches.join(' ')).toContain('CAP-002');
  });
});
