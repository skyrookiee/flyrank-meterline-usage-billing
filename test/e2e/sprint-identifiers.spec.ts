import { sprintIdentifiers } from '../../src/release/release-gate';

   
                                                   
  
                                                                                                  
                                                                               
   

function document(rows: readonly string[]): string {
  return [
    '# 00 · Sprint 0 — A level',
    '',
    '## 6. The increments',
    '',
    '| Increment | Title | Effort (ideal days) | Depends on | Test identifiers minted |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
  ].join('\n');
}

const STRATEGY = [
  '| Identifier | Increment | What it proves |',
  '| --- | --- | --- |',
  '| `UT-OPS-01` | CAP-001 | Something. |',
  '| `UT-OPS-02` | CAP-001 | Something. |',
  '| `IT-OPS-01` | CAP-002 | Something. |',
].join('\n');

describe('the identifiers the sprint documents name', () => {
  it('E2E-REL-38 passes a row that names the identifiers its increment mints', () => {
    const identifiers = sprintIdentifiers({
      documents: [
        {
          name: 'sprint-00',
          text: document([
            '| CAP-001 | A thing | 1.0 | none | `UT-OPS-01`, `UT-OPS-02` |',
            '| CAP-002 | A thing | 1.0 | CAP-001 | `IT-OPS-01` |',
          ]),
        },
      ],
      strategy: STRATEGY,
    });

    console.log('the mismatches', identifiers.mismatches);

    expect(identifiers.mismatches).toEqual([]);
  });

  it('E2E-REL-38 reports a row that omits an identifier its increment mints', () => {
    const identifiers = sprintIdentifiers({
      documents: [
        { name: 'sprint-00', text: document(['| CAP-001 | A thing | 1.0 | none | `UT-OPS-01` |']) },
      ],
      strategy: STRATEGY,
    });

    console.log('the mismatches', identifiers.mismatches);

    expect(identifiers.mismatches.join(' ')).toContain('UT-OPS-02');
  });

  it('E2E-REL-38 reports a row that names an identifier its increment does not mint', () => {
    const identifiers = sprintIdentifiers({
      documents: [
        {
          name: 'sprint-00',
          text: document([
            '| CAP-001 | A thing | 1.0 | none | `UT-OPS-01`, `UT-OPS-02`, `UT-OPS-09` |',
          ]),
        },
      ],
      strategy: STRATEGY,
    });

    console.log('the mismatches', identifiers.mismatches);

    expect(identifiers.mismatches.join(' ')).toContain('UT-OPS-09');
  });

  it('E2E-REL-38 reads a range as the identifiers it covers', () => {
    const identifiers = sprintIdentifiers({
      documents: [
        {
          name: 'sprint-00',
          text: document(['| CAP-001 | A thing | 1.0 | none | `UT-OPS-01` … `UT-OPS-02` |']),
        },
      ],
      strategy: STRATEGY,
    });

    console.log('the mismatches', identifiers.mismatches);

    expect(identifiers.mismatches).toEqual([]);
  });
});
