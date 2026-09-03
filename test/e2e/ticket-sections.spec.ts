import { ticketSections } from '../../src/release/release-gate';

   
                         
  
                                                                                             
                                                                 
   

function ticket(sections: readonly string[], identity: string): string {
  return [
    '# CAP-001 · A thing',
    '',
    ...sections.flatMap((heading, index) => [
      `## ${heading}`,
      '',
      ...(index === 0 ? identity.split('\n') : ['The section.']),
      '',
    ]),
  ].join('\n');
}

const IDENTITY = [
  '- **Increment ID:** CAP-001',
  '- **Depends on:** CAP-002',
  '- **Unblocks:** CAP-003',
].join('\n');

const EIGHT = [
  'A. Ticket identity',
  'B. Business and technical context',
  'C. Explicit scope',
  'D. Implementation blueprint',
  'E. Acceptance criteria',
  'F. Testing obligations',
  'G. Completion and limits',
  'H. Sequencing and dependencies',
];

describe('the shape of a ticket', () => {
  it('E2E-REL-30 passes a ticket that carries the eight sections', () => {
    const sections = ticketSections({
      tickets: [{ increment: 'CAP-001', text: ticket(EIGHT, IDENTITY) }],
    });

    console.log('the mismatches', sections.mismatches);

    expect(sections.mismatches).toEqual([]);
  });

  it('E2E-REL-30 reports a ticket that carries seven sections', () => {
    const sections = ticketSections({
      tickets: [{ increment: 'CAP-001', text: ticket(EIGHT.slice(0, 7), IDENTITY) }],
    });

    console.log('the mismatches', sections.mismatches);

    expect(sections.mismatches.join(' ')).toContain('CAP-001');
  });

  it('E2E-REL-30 reports a ticket whose sections are out of order', () => {
    const shuffled = [...EIGHT];
    shuffled[5] = 'G. Testing obligations';
    shuffled[6] = 'F. Completion and limits';

    const sections = ticketSections({
      tickets: [{ increment: 'CAP-001', text: ticket(shuffled, IDENTITY) }],
    });

    console.log('the mismatches', sections.mismatches);

    expect(sections.mismatches.join(' ')).toContain('CAP-001');
  });

  it('E2E-REL-30 reports a ticket that states no dependency', () => {
    const sections = ticketSections({
      tickets: [
        {
          increment: 'CAP-001',
          text: ticket(
            EIGHT,
            ['- **Increment ID:** CAP-001', '- **Unblocks:** CAP-003'].join('\n'),
          ),
        },
      ],
    });

    console.log('the mismatches', sections.mismatches);

    expect(sections.mismatches.join(' ')).toContain('CAP-001');
  });
});
