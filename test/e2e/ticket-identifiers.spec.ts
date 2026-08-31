import { ticketIdentifiers } from '../../src/release/release-gate';

   
                                  
  
                                                                                               
                                                                                 
   

                                                    
const TICKET = [
  '# CAP-001 · A thing',
  '',
  '## A. Ticket identity',
  '',
  '- **Increment ID:** CAP-001',
  '- **Title:** A thing',
  '- **Test identifiers minted:** `UT-OPS-01`, `UT-OPS-02`',
].join('\n');

const STRATEGY = [
  '| Identifier | Increment | What it proves |',
  '| --- | --- | --- |',
  '| `UT-OPS-01` | CAP-001 | Something. |',
  '| `UT-OPS-02` | CAP-001 | Something. |',
  '| `E2E-REL-03` | — | Reserved and unminted. |',
].join('\n');

describe('the identifiers a ticket names', () => {
  it('E2E-REL-26 passes when a ticket names only what its increment owns', () => {
    const identifiers = ticketIdentifiers({
      tickets: [{ increment: 'CAP-001', text: TICKET }],
      strategy: STRATEGY,
    });

    console.log('the mismatches', identifiers.mismatches);

    expect(identifiers.mismatches).toEqual([]);
  });

  it('E2E-REL-26 reports a ticket that names an identifier its increment does not own', () => {
    const wrong = TICKET.replace('`UT-OPS-01`, `UT-OPS-02`', '`UT-OPS-01`, `E2E-REL-03`');

    const identifiers = ticketIdentifiers({
      tickets: [{ increment: 'CAP-001', text: wrong }],
      strategy: STRATEGY,
    });

    console.log('the mismatches', identifiers.mismatches);

    expect(identifiers.mismatches.join(' ')).toContain('CAP-001');
    expect(identifiers.mismatches.join(' ')).toContain('E2E-REL-03');
  });
});
