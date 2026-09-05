import { contractErrorCodes } from '../../src/release/release-gate';

   
                                                  
  
                                                                                          
                                                              
   

const CONTRACT = [
  '### 3.2 The code catalogue',
  '',
  '| Code | Status | Meaning | Details |',
  '|---|---|---|---|',
  '| `VALIDATION_ERROR` | 400 | A body failed validation. | `fields`. |',
  '| `QUOTA_EXHAUSTED` | 429 | The allowance is used up. | \u2014 |',
  '| `INTERNAL_ERROR` | 500 | The request could not be answered. | \u2014 |',
].join('\n');

const CATALOGUE = [
  'export const ERROR_CATALOGUE = {',
  '  VALIDATION_ERROR: 400,',
  '  QUOTA_EXHAUSTED: 429,',
  '  INTERNAL_ERROR: 500,',
  '} as const;',
].join('\n');

describe("the error catalogue's codes and their statuses", () => {
  it('E2E-REL-53 passes when the codes and their statuses agree', () => {
    const codes = contractErrorCodes({ contract: CONTRACT, catalogue: CATALOGUE });

    console.log('the mismatches', codes.mismatches);

    expect(codes.mismatches).toEqual([]);
  });

  it('E2E-REL-53 names a code whose status the service answers differently', () => {
    const codes = contractErrorCodes({
      contract: CONTRACT,
      catalogue: CATALOGUE.replace('QUOTA_EXHAUSTED: 429', 'QUOTA_EXHAUSTED: 402'),
    });

    console.log('the mismatches', codes.mismatches);

    expect(codes.mismatches.join(' ')).toContain('QUOTA_EXHAUSTED');
    expect(codes.mismatches.join(' ')).toContain('429');
    expect(codes.mismatches.join(' ')).toContain('402');
  });

  it('E2E-REL-53 still names a code the contract holds and the service does not', () => {
    const codes = contractErrorCodes({
      contract: CONTRACT,
      catalogue: CATALOGUE.replace('  INTERNAL_ERROR: 500,\n', ''),
    });

    console.log('the mismatches', codes.mismatches);

    expect(codes.mismatches.join(' ')).toContain('INTERNAL_ERROR');
  });
});
