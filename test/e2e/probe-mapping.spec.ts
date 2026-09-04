import { probeMapping } from '../../src/release/release-gate';

   
                                                     
  
                                                                                              
                                                                                      
   

const CATALOGUE = [
  '| Id | The probe | Requirements exercised | What it proves |',
  '| --- | --- | --- | --- |',
  '| `P1` | One event for one key | `REQ-MTR-003` | Something. |',
  '| `P2` | The boundary | `REQ-QTA-001` | Something. |',
].join('\n');

const VALIDATION = [
  '  HP-01   `P1`   One event for one key  observed by `E2E-PRB-01` |',
  '  HP-02   `P2`   The boundary  observed by `E2E-PRB-02` |',
].join('\n');

describe('the catalogue probes in the validation document', () => {
  it('E2E-REL-41 passes a table that maps every catalogue probe', () => {
    const probes = probeMapping({ catalogue: CATALOGUE, validation: VALIDATION });

    console.log('the mismatches', probes.mismatches);

    expect(probes.mismatches).toEqual([]);
  });

  it('E2E-REL-41 reports a catalogue probe that no row maps', () => {
    const probes = probeMapping({
      catalogue: CATALOGUE,
      validation: '  HP-01   `P1`   One event for one key  observed by `E2E-PRB-01` |',
    });

    console.log('the mismatches', probes.mismatches);

    expect(probes.mismatches.join(' ')).toContain('P2');
  });

  it('E2E-REL-41 reports a row that maps a probe the catalogue does not hold', () => {
    const probes = probeMapping({
      catalogue: CATALOGUE,
      validation: VALIDATION + '\n  HP-03   `P3`   Something  observed by `E2E-PRB-09` |',
    });

    console.log('the mismatches', probes.mismatches);

    expect(probes.mismatches.join(' ')).toContain('P3');
  });
});
