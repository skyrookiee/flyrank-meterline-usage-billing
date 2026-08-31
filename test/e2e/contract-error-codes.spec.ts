import { contractErrorCodes } from '../../src/release/release-gate';

   
                                  
  
                                                                                                
                                                                      
   

                                     
const CONTRACT = [
  '### 3.2 The code catalogue',
  '',
  '| Code | Status | When |',
  '|---|---|---|',
  '| `VALIDATION_ERROR` | 400 | A payload is refused. |',
  '| `UNAUTHORIZED` | 401 | A caller has no valid token. |',
  '| `NOT_FOUND` | 404 | A row does not exist. |',
].join('\n');

                                               
const CATALOGUE = [
  'export const ERROR_CATALOGUE = {',
  '  VALIDATION_ERROR: { status: 400, message: "The request failed validation." },',
  '  UNAUTHORIZED: { status: 401, message: "The token did not verify." },',
  '  NOT_FOUND: { status: 404, message: "No such row." },',
  '} as const;',
].join('\n');

describe("the contract's error catalogue", () => {
  it('E2E-REL-18 passes when the two catalogues hold the same codes', () => {
    const codes = contractErrorCodes({ contract: CONTRACT, catalogue: CATALOGUE });

    console.log('the mismatches', codes.mismatches);

    expect(codes.codes).toBe(3);
    expect(codes.mismatches).toEqual([]);
  });

  it('E2E-REL-18 reports a code the catalogue holds and the contract does not', () => {
    const codes = contractErrorCodes({
      contract: CONTRACT.replace('| `NOT_FOUND` | 404 | A row does not exist. |', ''),
      catalogue: CATALOGUE,
    });

    console.log('the mismatches', codes.mismatches);

    expect(codes.mismatches.join(' ')).toContain('NOT_FOUND');
  });

  it('E2E-REL-18 reports a code the contract names and the service does not answer with', () => {
    const codes = contractErrorCodes({
      contract: CONTRACT,
      catalogue: CATALOGUE.replace('  NOT_FOUND: { status: 404, message: "No such row." },\n', ''),
    });

    console.log('the mismatches', codes.mismatches);

    expect(codes.mismatches.join(' ')).toContain('NOT_FOUND');
  });
});
