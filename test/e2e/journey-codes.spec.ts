import { journeyCodes } from '../../src/release/release-gate';

   
                                            
  
                                                                                           
                                                                                   
   

const CONTRACT = [
  '| Code | Meaning |',
  '| --- | --- |',
  '| `VALIDATION_ERROR` | The request was refused. |',
  '| `UNAUTHORIZED` | The token did not verify. |',
  '| `PLAN_LIMIT_EXCEEDED` | The allowance was reached. |',
].join('\n');

describe('the refusal codes the user journeys name', () => {
  it('E2E-REL-45 passes a decision table whose codes the contract defines', () => {
    const codes = journeyCodes({
      journeys: [
        '| A wrong password | `UNAUTHORIZED` | The password was wrong. |',
        '| An exhausted allowance | `PLAN_LIMIT_EXCEEDED` | The allowance was reached. |',
      ].join('\n'),
      contract: CONTRACT,
    });

    console.log('the mismatches', codes.mismatches);

    expect(codes.mismatches).toEqual([]);
  });

  it('E2E-REL-45 reports a code the contract does not define', () => {
    const codes = journeyCodes({
      journeys: '| A wrong password | `WRONG_PASSWORD` | The password was wrong. |',
      contract: CONTRACT,
    });

    console.log('the mismatches', codes.mismatches);

    expect(codes.mismatches.join(' ')).toContain('WRONG_PASSWORD');
  });
});
