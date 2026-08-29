import { deliverySequence } from '../../src/release/release-gate';

   
                         
  
                                                                                          
                                                           
   

                                              
function plan(increments: readonly string[]): string {
  return [
    '  Increment   Title   Effort   Depends on  ',
    ' --- --- --- --- --- ',
    ...increments.map((increment) => `  ${increment}   A thing   1.0   CAP-001  `),
  ].join('\n');
}

                                                
function ledger(increments: readonly string[]): string {
  return [
    '| Increment | Title | Level | Status | Depends on | Commit | Evidence | Issues |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...increments.map(
      (increment) =>
        `| ${increment} | A thing | 9 | done | CAP-001 | \`abc1234\` | evidence | none |`,
    ),
  ].join('\n');
}

describe('the delivery sequence', () => {
  it('E2E-REL-15 passes when the plan and the ledger name the same increments', () => {
    const sequence = deliverySequence({
      plan: plan(['CAP-001', 'CAP-002']),
      ledger: ledger(['CAP-001', 'CAP-002']),
    });

    console.log('the mismatches', sequence.mismatches);

    expect(sequence.increments).toBe(2);
    expect(sequence.mismatches).toEqual([]);
  });

  it('E2E-REL-15 reports an increment the plan names and the ledger does not', () => {
    const sequence = deliverySequence({
      plan: plan(['CAP-001', 'CAP-002']),
      ledger: ledger(['CAP-001']),
    });

    console.log('the mismatches', sequence.mismatches);

    expect(sequence.mismatches.join(' ')).toContain('CAP-002');
  });

  it('E2E-REL-15 reports an increment the ledger holds and the plan does not', () => {
    const sequence = deliverySequence({
      plan: plan(['CAP-001']),
      ledger: ledger(['CAP-001', 'CAP-002']),
    });

    console.log('the mismatches', sequence.mismatches);

    expect(sequence.mismatches.join(' ')).toContain('CAP-002');
  });

  it('E2E-REL-15 reports an increment the plan names twice', () => {
    const sequence = deliverySequence({
      plan: plan(['CAP-001', 'CAP-001']),
      ledger: ledger(['CAP-001']),
    });

    console.log('the mismatches', sequence.mismatches);

    expect(sequence.mismatches.join(' ')).toContain('CAP-001');
  });
});
