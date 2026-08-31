import { eventOutcomes } from '../../src/release/release-gate';

   
                                 
  
                                                                                          
                                                                              
   

                                                                  
const CODE = [
  {
    name: 'the provider event receipt',
    text: "export type ProviderEventOutcome = 'ignored' | 'applied';",
  },
  {
    name: 'the provider event action',
    text: "return { received: true, eventId: event.id, outcome: 'duplicate', duplicate: true };",
  },
];

                                          
const DOCUMENT = [
  'Every event the service receives and verifies is recorded, with an outcome from a closed set:',
  '`applied`, `duplicate`, and `ignored`.',
].join(' ');

describe("the recorded event's outcomes", () => {
  it('E2E-REL-25 passes when the document names the outcomes the service writes', () => {
    const outcomes = eventOutcomes({ code: CODE, document: DOCUMENT });

    console.log('the mismatches', outcomes.mismatches);

    expect(outcomes.outcomes).toEqual(['applied', 'duplicate', 'ignored']);
    expect(outcomes.mismatches).toEqual([]);
  });

  it('E2E-REL-25 reports an outcome the document names that the service never writes', () => {
    const outcomes = eventOutcomes({
      code: CODE,
      document:
        'Every event the service receives and verifies is recorded, with an outcome from a closed set: `applied`, `duplicate`, `ignored`, and `rejected`.',
    });

    console.log('the mismatches', outcomes.mismatches);

    expect(outcomes.mismatches.join(' ')).toContain('rejected');
  });

  it('E2E-REL-25 reports an outcome the service writes that the document does not name', () => {
    const outcomes = eventOutcomes({
      code: CODE,
      document:
        'Every event the service receives and verifies is recorded, with an outcome from a closed set: `applied` and `ignored`.',
    });

    console.log('the mismatches', outcomes.mismatches);

    expect(outcomes.mismatches.join(' ')).toContain('duplicate');
  });
});
