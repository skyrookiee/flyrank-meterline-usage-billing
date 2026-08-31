import { ticketContract } from '../../src/release/release-gate';

   
                                                    
  
                                                                                              
                                                                                            
   

                                           
const FULL = [
  '# CAP-001 · A thing',
  '',
  '## E. Acceptance criteria',
  '',
  '**AC-1 —**',
  '**Given** one',
  '**When** two',
  '**Then** three',
  '',
  '**AC-2 —**',
  '**Given** one',
  '**When** two',
  '**Then** three',
  '',
  '**AC-3 —**',
  '**Given** one',
  '**When** two',
  '**Then** three',
  '',
  '**AC-4 —**',
  '**Given** one',
  '**When** two',
  '**Then** three',
  '',
  '**AC-5 —**',
  '**Given** one',
  '**When** two',
  '**Then** three',
  '',
  '**AC-6 —**',
  '**Given** one',
  '**When** two',
  '**Then** three',
].join('\n');

                                                                                   
const SHORT_AND_NAMED = [
  '# CAP-002 · Another thing',
  '',
  '## E. Acceptance criteria',
  '',
  '**The kinds this increment does not cover:** the unauthorised path, the validation failure.',
  '',
  '**AC-1 —**',
  '**Given** one',
  '**When** two',
  '**Then** three',
  '',
  '**AC-2 —**',
  '**Given** one',
  '**When** two',
  '**Then** three',
].join('\n');

                                                            
const SHORT_AND_SILENT = SHORT_AND_NAMED.replace(
  '**The kinds this increment does not cover:** the unauthorised path, the validation failure.\n\n',
  '',
);

describe('the increment contract', () => {
  it('E2E-REL-27 passes when a ticket carries six scenarios', () => {
    const contract = ticketContract({ tickets: [{ increment: 'CAP-001', text: FULL }] });

    console.log('the mismatches', contract.mismatches);

    expect(contract.mismatches).toEqual([]);
  });

  it('E2E-REL-27 passes when a ticket names the kinds it does not cover', () => {
    const contract = ticketContract({ tickets: [{ increment: 'CAP-002', text: SHORT_AND_NAMED }] });

    console.log('the mismatches', contract.mismatches);

    expect(contract.mismatches).toEqual([]);
  });

  it('E2E-REL-27 reports a ticket that carries fewer scenarios and says nothing', () => {
    const contract = ticketContract({
      tickets: [{ increment: 'CAP-002', text: SHORT_AND_SILENT }],
    });

    console.log('the mismatches', contract.mismatches);

    expect(contract.mismatches.join(' ')).toContain('CAP-002');
  });

  it('E2E-REL-27 reports every ticket that carries fewer scenarios and says nothing', () => {
    const contract = ticketContract({
      tickets: [
        { increment: 'CAP-002', text: SHORT_AND_SILENT },
        { increment: 'CAP-003', text: SHORT_AND_SILENT },
      ],
    });

    console.log('the mismatches', contract.mismatches);

    expect(contract.mismatches.length).toBe(2);
  });
});
