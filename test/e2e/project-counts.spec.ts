import { projectCounts } from '../../src/release/release-gate';

   
                        
  
                                                                                             
                                                                                           
                                                                                                
                                                
   

function ledger(rows: number): string {
  const lines = [];
  for (let index = 1; index <= rows; index += 1) {
    lines.push(
      `| CAP-${String(index).padStart(3, '0')} | A thing | 9 | done | CAP-001 | \`abc1234\` | evidence | none |`,
    );
  }
  return `${lines.join('\n')}\n\nAll ${rows} increments are done.`;
}

function plan(days: number, increments: number, stated: string): string {
  return [
    '  Sprint   Level   Theme   Effort   Increments  ',
    ' --- --- --- --- --- ',
    `  0   0   A theme   ${days}   ${increments}  `,
    `      **Total**   **${stated}**   **${increments}**  `,
  ].join('\n');
}

const MANIFEST =
  '# The delivery model: ten maturity levels, 3 increments.\ndelivery:\n  levels: 10\n  increments: 3\n  effort_ideal_days: 1.5\n';

describe("the project's counts", () => {
  it('E2E-REL-06 derives the count and the effort from the ledger and the plan', () => {
    const counts = projectCounts({
      ledger: ledger(3),
      plan: plan(1.5, 3, '1.5'),
      manifest: MANIFEST,
      readme: '3 increments, 1.5 ideal engineering days.',
      buildlog: '10 levels, 3 increments, 1.5 ideal engineering days.',
      validation: 'The status is: 3 increments built and verified.',
    });

    console.log('the derived counts', counts);

    expect(counts.increments).toBe(3);
    expect(counts.days).toBe(1.5);
    expect(counts.mismatches).toEqual([]);
  });

  it('E2E-REL-06 reports a document that states a different count', () => {
    const counts = projectCounts({
      ledger: ledger(3),
      plan: plan(1.5, 3, '1.5'),
      manifest: MANIFEST,
      readme: 'All 80 increments are built.',
      buildlog: '10 levels, 3 increments, 1.5 ideal engineering days.',
      validation: 'The status is: 3 increments built and verified.',
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches).toHaveLength(1);
    expect(counts.mismatches[0]).toContain('the readme');
  });

  it('E2E-REL-06 reports a plan whose total does not match its own rows', () => {
    const counts = projectCounts({
      ledger: ledger(3),
      plan: plan(1.5, 3, '9.0'),
      manifest: MANIFEST,
      readme: '3 increments, 1.5 ideal engineering days.',
      buildlog: '10 levels, 3 increments, 1.5 ideal engineering days.',
      validation: 'The status is: 3 increments built and verified.',
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches.length).toBeGreaterThan(0);
    expect(counts.mismatches.join(' ')).toContain('level rows sum to 1.5 days');
  });

  it('E2E-REL-06 reports a manifest that states a different effort', () => {
    const counts = projectCounts({
      ledger: ledger(3),
      plan: plan(1.5, 3, '1.5'),
      manifest:
        '# The delivery model: ten maturity levels, 3 increments.\ndelivery:\n  levels: 10\n  increments: 3\n  effort_ideal_days: 9.5\n',
      readme: '3 increments, 1.5 ideal engineering days.',
      buildlog: '10 levels, 3 increments, 1.5 ideal engineering days.',
      validation: 'The status is: 3 increments built and verified.',
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches.join(' ')).toContain('the manifest says 9.5');
  });

  it('E2E-REL-06 reports a manifest that states a different count', () => {
    const counts = projectCounts({
      ledger: ledger(3),
      plan: plan(1.5, 3, '1.5'),
      manifest:
        '# The delivery model: ten maturity levels, 80 increments.\ndelivery:\n  levels: 10\n  increments: 80\n  effort_ideal_days: 1.5\n',
      readme: '3 increments, 1.5 ideal engineering days.',
      buildlog: '10 levels, 3 increments, 1.5 ideal engineering days.',
      validation: 'The status is: 3 increments built and verified.',
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches.join(' ')).toContain('the manifest says 80 increments');
  });
});
