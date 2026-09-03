import { sprintDocuments } from '../../src/release/release-gate';

   
                                       
  
                                                                                            
                                                             
   

function document(level: number, increments: readonly string[], total: string): string {
  return [
    `# 0${level} · Sprint ${level} — A level`,
    '',
    '## 6. The increments',
    '',
    '| Increment | Title | Effort (ideal days) | Depends on |',
    '| --- | --- | --- | --- |',
    ...increments.map((increment) => `| ${increment} | A thing | 1.0 | CAP-001 |`),
    `| | **Total** | **${total}** | |`,
    '',
    'The sprint assumes two engineers, with 10.0 ideal engineering days of increment work.',
  ].join('\n');
}

const LEDGER = [
  '| CAP-001 | A thing | 1 | done | CAP-000 | `aaaaaaa` | evidence | issues |',
  '| CAP-002 | A thing | 1 | done | CAP-001 | `bbbbbbb` | evidence | issues |',
  '| CAP-003 | A thing | 1 | done | CAP-002 | `ccccccc` | evidence | issues |',
].join('\n');

describe('the sprint documents and the ledger', () => {
  it('E2E-REL-32 passes a document that names the ledger increments and their total', () => {
    const sprints = sprintDocuments({
      documents: [
        { name: 'sprint-01', text: document(1, ['CAP-001', 'CAP-002', 'CAP-003'], '3.0') },
      ],
      ledger: LEDGER,
    });

    console.log('the mismatches', sprints.mismatches);

    expect(sprints.mismatches).toEqual([]);
  });

  it('E2E-REL-32 reports a document that names an increment the ledger does not hold', () => {
    const sprints = sprintDocuments({
      documents: [
        {
          name: 'sprint-01',
          text: document(1, ['CAP-001', 'CAP-002', 'CAP-003', 'CAP-009'], '4.0'),
        },
      ],
      ledger: LEDGER,
    });

    console.log('the mismatches', sprints.mismatches);

    expect(sprints.mismatches.join(' ')).toContain('CAP-009');
  });

  it('E2E-REL-32 reports a document whose total is not its own increments', () => {
    const sprints = sprintDocuments({
      documents: [
        { name: 'sprint-01', text: document(1, ['CAP-001', 'CAP-002', 'CAP-003'], '2.5') },
      ],
      ledger: LEDGER,
    });

    console.log('the mismatches', sprints.mismatches);

    expect(sprints.mismatches.join(' ')).toContain('2.5');
    expect(sprints.mismatches.join(' ')).toContain('3');
  });

  it('E2E-REL-32 reports an increment the document omits', () => {
    const sprints = sprintDocuments({
      documents: [{ name: 'sprint-01', text: document(1, ['CAP-001', 'CAP-002'], '2.0') }],
      ledger: LEDGER,
    });

    console.log('the mismatches', sprints.mismatches);

    expect(sprints.mismatches.join(' ')).toContain('CAP-003');
  });
});
