import { validationProbes } from '../../src/release/release-gate';

   
                                         
  
                                                                                              
                                    
   

describe("the validation document's probe table", () => {
  it('E2E-REL-44 passes a table whose rows name identifiers the suite holds', () => {
    const probes = validationProbes({
      validation: [
        '  HP-01   `P2`   The boundary  observed by `E2E-PRB-02` |',
        '  HP-02   —   Something else  observed by `E2E-PRB-06` |',
      ].join('\n'),
      suite: ['E2E-PRB-02', 'E2E-PRB-06'],
    });

    console.log('the mismatches', probes.mismatches);

    expect(probes.mismatches).toEqual([]);
  });

  it('E2E-REL-44 reports a row that names an identifier the suite does not hold', () => {
    const probes = validationProbes({
      validation: '  HP-01   `P2`   The boundary  observed by `E2E-PRB-99` |',
      suite: ['E2E-PRB-02'],
    });

    console.log('the mismatches', probes.mismatches);

    expect(probes.mismatches.join(' ')).toContain('E2E-PRB-99');
  });
});
