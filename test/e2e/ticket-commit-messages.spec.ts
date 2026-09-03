import { ticketCommitMessages } from '../../src/release/release-gate';

   
                                      
  
                                                                                               
                                                                                               
   

                                                     
function ticket(increment: string, message: string | undefined): string {
  return [
    `# ${increment} · A thing`,
    '',
    '## A. Ticket identity',
    '',
    `- **Increment ID:** ${increment}`,
    ...(message === undefined
      ? []
      : [
          '',
          '**Commit.** One atomic commit, with this message and no other:',
          '',
          '```text',
          message,
          '```',
        ]),
    '',
    '## H. Definition of done',
  ].join('\n');
}

describe('the commit message a ticket states', () => {
  it('E2E-REL-33 passes a ticket that states the message', () => {
    const stated = ticketCommitMessages({
      tickets: [
        {
          increment: 'CAP-001',
          text: ticket('CAP-001', 'feat(CAP-001): the thing the increment does'),
        },
      ],
    });

    console.log('the mismatches', stated.mismatches);

    expect(stated.mismatches).toEqual([]);
  });

  it('E2E-REL-33 reports a ticket that states no message', () => {
    const stated = ticketCommitMessages({
      tickets: [{ increment: 'CAP-001', text: ticket('CAP-001', undefined) }],
    });

    console.log('the mismatches', stated.mismatches);

    expect(stated.mismatches.join(' ')).toContain('CAP-001');
  });

  it('E2E-REL-33 reports a ticket whose message names another increment', () => {
    const stated = ticketCommitMessages({
      tickets: [
        {
          increment: 'CAP-001',
          text: ticket('CAP-001', 'feat(CAP-002): the thing the increment does'),
        },
      ],
    });

    console.log('the mismatches', stated.mismatches);

    expect(stated.mismatches.join(' ')).toContain('CAP-002');
  });

  it('E2E-REL-33 reports a ticket whose message is written in another shape', () => {
    const stated = ticketCommitMessages({
      tickets: [{ increment: 'CAP-001', text: ticket('CAP-001', 'the thing the increment does') }],
    });

    console.log('the mismatches', stated.mismatches);

    expect(stated.mismatches.join(' ')).toContain('CAP-001');
  });
});
