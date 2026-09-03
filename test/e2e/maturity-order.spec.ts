import { maturityOrder } from '../../src/release/release-gate';

   
                                             
  
                                                                                             
                                                                                            
                     
   

                                                            
function ticket(increment: string, level: number, depends: string): string {
  return [
    `# ${increment} · A thing`,
    '',
    '## A. Ticket identity',
    '',
    `- **Increment ID:** ${increment}`,
    `- **Maturity level:** ${level}`,
    `- **Depends on:** ${depends}`,
  ].join('\n');
}

describe('the order the increments are delivered in', () => {
  it('E2E-REL-29 passes when no increment depends on a later level', () => {
    const order = maturityOrder({
      tickets: [
        { increment: 'CAP-001', text: ticket('CAP-001', 6, 'CAP-002') },
        { increment: 'CAP-002', text: ticket('CAP-002', 4, 'CAP-003') },
        { increment: 'CAP-003', text: ticket('CAP-003', 2, 'nothing') },
      ],
    });

    console.log('the mismatches', order.mismatches);

    expect(order.mismatches).toEqual([]);
  });

  it('E2E-REL-29 reports an increment that depends on a later level', () => {
    const order = maturityOrder({
      tickets: [
        { increment: 'CAP-001', text: ticket('CAP-001', 6, 'CAP-002') },
        { increment: 'CAP-002', text: ticket('CAP-002', 8, 'nothing') },
      ],
    });

    console.log('the mismatches', order.mismatches);

    expect(order.mismatches.join(' ')).toContain('CAP-001');
    expect(order.mismatches.join(' ')).toContain('8');
  });

  it('E2E-REL-29 reports an increment that reaches a later level through its dependencies', () => {
    const order = maturityOrder({
      tickets: [
        { increment: 'CAP-001', text: ticket('CAP-001', 3, 'CAP-002') },
        { increment: 'CAP-002', text: ticket('CAP-002', 5, 'CAP-003') },
        { increment: 'CAP-003', text: ticket('CAP-003', 9, 'nothing') },
      ],
    });

    console.log('the mismatches', order.mismatches);

    expect(order.mismatches.join(' ')).toContain('CAP-001');
    expect(order.mismatches.join(' ')).toContain('9');
  });
});
