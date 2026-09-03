import { sprintCounts } from '../../src/release/release-gate';

   
                                         
  
                                                                                           
                                                                                            
   

function ticket(increment: string, level: number): string {
  return [
    `# ${increment} · A thing`,
    '',
    '## A. Ticket identity',
    '',
    `- **Increment ID:** ${increment}`,
    `- **Maturity level:** ${level}`,
  ].join('\n');
}

const STRATEGY = [
  '| Identifier | Increment | What it proves |',
  '| --- | --- | --- |',
  '| `UT-OPS-01` | CAP-001 | Something. |',
  '| `UT-OPS-02` | CAP-001 | Something. |',
  '| `IT-OPS-01` | CAP-002 | Something. |',
].join('\n');

const TICKETS = [
  { increment: 'CAP-001', text: ticket('CAP-001', 0) },
  { increment: 'CAP-002', text: ticket('CAP-002', 0) },
];

                                                       
function document(count: string, total: string): string {
  return [
    '# 00 · Sprint 0 — A level',
    '',
    '## 6. The increments',
    '',
    '| Increment | Title | Effort (ideal days) | Depends on | Test identifiers minted |',
    '| --- | --- | --- | --- | --- |',
    '| CAP-001 | A thing | 1.0 | none | `UT-OPS-01`, `UT-OPS-02` |',
    '| CAP-002 | A thing | 1.0 | CAP-001 | `IT-OPS-01` |',
    `| | **Total** | **1.0** | | | ${total} |`,
    '',
    'It is checked by the ' + count + ' test identifiers minted here.',
  ].join('\n');
}

describe('the counts the sprint documents state', () => {
  it('E2E-REL-40 passes a document that states the count the inventory holds', () => {
    const counts = sprintCounts({
      documents: [{ name: 'sprint-00', text: document('three', '2 unit, 1 integration') }],
      tickets: TICKETS,
      strategy: STRATEGY,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches).toEqual([]);
  });

  it('E2E-REL-40 reports a document whose prose count is wrong', () => {
    const counts = sprintCounts({
      documents: [{ name: 'sprint-00', text: document('two', '2 unit, 1 integration') }],
      tickets: TICKETS,
      strategy: STRATEGY,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches.join(' ')).toContain('sprint-00');
  });

  it('E2E-REL-40 reports a document whose breakdown is wrong', () => {
    const counts = sprintCounts({
      documents: [{ name: 'sprint-00', text: document('three', '1 unit, 1 integration') }],
      tickets: TICKETS,
      strategy: STRATEGY,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches.join(' ')).toContain('sprint-00');
  });
});
