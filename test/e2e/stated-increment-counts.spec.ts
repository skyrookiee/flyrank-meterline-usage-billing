import { statedIncrementCounts } from '../../src/release/release-gate';

   
                                                          
  
                                                                                         
                                                                            
   

                                                     
function document(text: string): { name: string; text: string } {
  return { name: 'the readme', text };
}

const LEDGER = [
  '| CAP-001 | A thing | 0 | done | none | `aaaaaaa` | evidence | issues |',
  '| CAP-002 | A thing | 1 | done | CAP-001 | `bbbbbbb` | evidence | issues |',
  '| CAP-003 | A thing | 1 | done | CAP-002 | `ccccccc` | evidence | issues |',
].join('\n');

describe('the counts the documents state', () => {
  it('E2E-REL-43 passes a document that states the count the ledger holds', () => {
    const counts = statedIncrementCounts({
      documents: [document('All 3 increments are built, committed and verified.')],
      ledger: LEDGER,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches).toEqual([]);
  });

  it('E2E-REL-43 passes a document that states a level count in words', () => {
    const counts = statedIncrementCounts({
      documents: [document('The two increments of the level are merged and verified.')],
      ledger: LEDGER,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches).toEqual([]);
  });

  it('E2E-REL-43 reports a document that states a count the project does not hold', () => {
    const counts = statedIncrementCounts({
      documents: [document('All 80 increments are built, committed and verified.')],
      ledger: LEDGER,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches.join(' ')).toContain('80');
  });

  it('E2E-REL-43 reports a document that states a count in words the project does not hold', () => {
    const counts = statedIncrementCounts({
      documents: [document('All eighty increments are built, committed and verified.')],
      ledger: LEDGER,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches.join(' ')).toContain('80');
  });
});
