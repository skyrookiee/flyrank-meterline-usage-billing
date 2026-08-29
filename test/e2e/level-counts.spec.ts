import { levelCounts } from '../../src/release/release-gate';

   
                    
  
                                                                                            
                                                                                              
                                                                 
   

                                                                                
function ledger(levels: readonly number[]): string {
  const rows = levels.map((level, index) => {
    const id = `CAP-${String(index + 1).padStart(3, '0')}`;
    return `| ${id} | A thing | ${level} | done | CAP-001 | \`abc1234\` | evidence | none |`;
  });

  const counts = new Map<number, number>();
  for (const level of levels) {
    counts.set(level, (counts.get(level) ?? 0) + 1);
  }

  const summary = [...counts.entries()].map(
    ([level, increments]) =>
      `| ${level} | A theme | ${increments} | ${increments} | 0 | 0 | 0 | 0 |`,
  );
  const total = levels.length;

  return [
    '# Delivery ledger',
    '',
    '| Increment | Title | Level | Status | Depends on | Commit | Evidence | Issues |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    '## Summary',
    '',
    '| Level | Theme | Increments | Done | In progress | Blocked | Deferred | Not started |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...summary,
    `| | **Total** | **${total}** | **${total}** | **0** | **0** | **0** | **0** |`,
  ].join('\n');
}

function plan(counts: readonly [number, number][]): string {
  const rows = counts.map(
    ([level, increments]) => `  ${level}   ${level}   A theme   1.0   ${increments}  `,
  );
  const total = counts.reduce((sum, [, increments]) => sum + increments, 0);

  return [
    '  Sprint   Level   Theme   Effort   Increments  ',
    ' --- --- --- --- --- ',
    ...rows,
    `      **Total**   **${total}.0**   **${total}**  `,
  ].join('\n');
}

function readme(counts: readonly [number, number][]): string {
  const rows = counts.map(
    ([level, increments]) => `| ${level} | ${level} | A theme | ${increments} |`,
  );

  return ['| Level | Sprint | Theme | Increments |', '|---|---|---|---|', ...rows].join('\n');
}

function validation(counts: readonly [number, number, number][]): string {
  const rows = counts.map(
    ([level, increments, days]) =>
      `  ${level}   A theme   ${increments}   ${days.toFixed(1)}   The level demonstrates something.  `,
  );

  return [
    '  Level   Theme   Increments   effort (ideal days)   What the level demonstrates  ',
    ' --- --- --- --- --- ',
    ...rows,
  ].join('\n');
}

const COUNTS: readonly [number, number][] = [
  [0, 2],
  [1, 1],
];

describe('the level counts', () => {
  it('E2E-REL-07 derives the count of each level from the ledger', () => {
    const counts = levelCounts({
      ledger: ledger([0, 0, 1]),
      plan: plan(COUNTS),
      readme: readme(COUNTS),
      validation: validation([
        [0, 2, 1],
        [1, 1, 1],
      ]),
    });

    console.log('the derived level counts', counts);

    expect(counts.levels).toEqual([
      { level: 0, increments: 2 },
      { level: 1, increments: 1 },
    ]);
    expect(counts.mismatches).toEqual([]);
  });

  it('E2E-REL-07 reports a summary table that states a different count', () => {
    const counts = levelCounts({
      ledger: ledger([0, 0, 1]),
      plan: plan(COUNTS),
      readme: readme(COUNTS),
      validation: validation([
        [0, 2, 1],
        [1, 1, 1],
      ]),
    });

    const wrong = levelCounts({
      ledger: ledger([0, 0, 1]).replace('| 1 | A theme | 1 |', '| 1 | A theme | 4 |'),
      plan: plan(COUNTS),
      readme: readme(COUNTS),
      validation: validation([
        [0, 2, 1],
        [1, 1, 1],
      ]),
    });

    console.log('the mismatches', wrong.mismatches);

    expect(counts.mismatches).toEqual([]);
    expect(wrong.mismatches.join(' ')).toContain("the delivery ledger's summary table");
    expect(wrong.mismatches.join(' ')).toContain('level 1');
  });

  it('E2E-REL-07 reports the readme delivery table when it disagrees', () => {
    const wrong = levelCounts({
      ledger: ledger([0, 0, 1]),
      plan: plan(COUNTS),
      readme: readme([
        [0, 2],
        [1, 1],
        [2, 7],
      ]),
      validation: validation([
        [0, 2, 1],
        [1, 1, 1],
      ]),
    });

    console.log('the mismatches', wrong.mismatches);

    expect(wrong.mismatches.join(' ')).toContain("the readme's delivery table");
    expect(wrong.mismatches.join(' ')).toContain('level 2');
  });

  it('E2E-REL-07 reports the delivery plan when it disagrees', () => {
    const wrong = levelCounts({
      ledger: ledger([0, 0, 1]),
      plan: plan([
        [0, 2],
        [1, 5],
      ]),
      readme: readme(COUNTS),
      validation: validation([
        [0, 2, 1],
        [1, 1, 1],
      ]),
    });

    console.log('the mismatches', wrong.mismatches);

    expect(wrong.mismatches.join(' ')).toContain("the delivery plan's level rows");
    expect(wrong.mismatches.join(' ')).toContain('level 1');
  });

  it('E2E-REL-07 reports the validation document when its ladder table disagrees', () => {
    const wrong = levelCounts({
      ledger: ledger([0, 0, 1]),
      plan: plan(COUNTS),
      readme: readme(COUNTS),
      validation: validation([
        [0, 2, 1],
        [1, 4, 1],
      ]),
    });

    console.log('the mismatches', wrong.mismatches);

    expect(wrong.mismatches.join(' ')).toContain("the validation document's ladder table");
    expect(wrong.mismatches.join(' ')).toContain('level 1');
  });

  it('E2E-REL-07 reports a ladder table whose effort disagrees with the plan', () => {
    const wrong = levelCounts({
      ledger: ledger([0, 0, 1]),
      plan: plan(COUNTS),
      readme: readme(COUNTS),
      validation: validation([
        [0, 2, 10],
        [1, 1, 13],
      ]),
    });

    console.log('the mismatches', wrong.mismatches);

    expect(wrong.mismatches.join(' ')).toContain('ideal engineering days');
    expect(wrong.mismatches.join(' ')).toContain('level 1');
  });

  it('E2E-REL-07 reports a summary table whose total disagrees with its own rows', () => {
    const wrong = levelCounts({
      ledger: ledger([0, 0, 1]).replace('| | **Total** | **3** |', '| | **Total** | **9** |'),
      plan: plan(COUNTS),
      readme: readme(COUNTS),
      validation: validation([
        [0, 2, 1],
        [1, 1, 1],
      ]),
    });

    console.log('the mismatches', wrong.mismatches);

    expect(wrong.mismatches.join(' ')).toContain('totals 9');
    expect(wrong.mismatches.join(' ')).toContain('sum to 3');
  });
});
