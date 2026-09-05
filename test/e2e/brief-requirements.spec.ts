import { briefRequirements } from '../../src/release/release-gate';

   
                                 
  
                                                                                             
                                                                                              
   

const CATALOGUE = [
  '| Requirement | Capability specification | Delivering increments | Proving test identifiers |',
  '|---|---|---|---|',
  '| `REQ-MTR-001` | `usage-metering` | CAP-029 | UT-MTR-03, E2E-PRB-01 |',
  '| `REQ-MTR-003` | `usage-metering` | CAP-029 | E2E-MTR-01 |',
].join('\n');

const MAP = [
  "| # | The brief's box | The requirement that answers it | The proof |",
  '|---|---|---|---|',
  '| 1 | Metering | `REQ-MTR-001` | `E2E-PRB-01` |',
  '| 2 | The retried action | `REQ-MTR-003` | `E2E-MTR-01` |',
].join('\n');

describe("the brief's requirement boxes", () => {
  it('E2E-REL-56 passes when every row names a requirement and a proof it makes', () => {
    const brief = briefRequirements({ map: MAP, catalogue: CATALOGUE });

    console.log('the mismatches', brief.mismatches);

    expect(brief.mismatches).toEqual([]);
    expect(brief.rows).toBe(2);
  });

  it('E2E-REL-56 names a requirement the catalogue does not hold', () => {
    const brief = briefRequirements({
      map: MAP.replace('`REQ-MTR-003`', '`REQ-XXX-999`'),
      catalogue: CATALOGUE,
    });

    console.log('the mismatches', brief.mismatches);

    expect(brief.mismatches.join(' ')).toContain('REQ-XXX-999');
  });

  it('E2E-REL-56 names a proof no requirement makes', () => {
    const brief = briefRequirements({
      map: MAP.replace('`E2E-PRB-01`', '`E2E-NOP-01`'),
      catalogue: CATALOGUE,
    });

    console.log('the mismatches', brief.mismatches);

    expect(brief.mismatches.join(' ')).toContain('E2E-NOP-01');
  });
});
