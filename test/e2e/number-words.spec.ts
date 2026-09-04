import { sprintCounts, statedIncrementCounts } from '../../src/release/release-gate';

   
                                           
  
                                                                                        
                                                                                         
                
   

const LEDGER = [
  '| CAP-001 | A thing | 0 | done | none | `aaaaaaa` | evidence | issues |',
  '| CAP-002 | A thing | 1 | done | CAP-001 | `bbbbbbb` | evidence | issues |',
  '| CAP-003 | A thing | 1 | done | CAP-002 | `ccccccc` | evidence | issues |',
].join('\n');

const STRATEGY = [
  '| Identifier | Increment | What it proves |',
  '| --- | --- | --- |',
  '| `UT-OPS-01` | CAP-001 | Something. |',
  '| `UT-OPS-02` | CAP-001 | Something. |',
  '| `IT-OPS-01` | CAP-002 | Something. |',
].join('\n');

const TICKETS = [
  {
    increment: 'CAP-001',
    text: ['# CAP-001 · A thing', '', '- **Maturity level:** 0'].join('\n'),
  },
  {
    increment: 'CAP-002',
    text: ['# CAP-002 · A thing', '', '- **Maturity level:** 0'].join('\n'),
  },
];

describe('the counts the documents state in words', () => {
  it('E2E-REL-49 reads an increment count written as a compound number', () => {
    const counts = statedIncrementCounts({
      documents: [
        {
          name: 'the readme',
          text: 'All sixty-five increments are built, committed and verified.',
        },
      ],
      ledger: LEDGER,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches.join(' ')).toContain('65');
  });

  it('E2E-REL-49 reads a requirement count written as a compound number', () => {
    const counts = statedIncrementCounts({
      documents: [
        {
          name: 'the catalogue',
          text: 'All sixty-five requirements are delivered by the increments that carry them.',
        },
      ],
      ledger: LEDGER,
      requirements: 65,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches).toEqual([]);
  });

  it('E2E-REL-49 reads a sprint count written as a compound number', () => {
    const counts = sprintCounts({
      documents: [
        {
          name: 'sprint-00',
          text: [
            '# 00 · Sprint 0 — A level',
            '',
            'It is checked by the sixty-six test identifiers minted here.',
          ].join('\n'),
        },
      ],
      tickets: TICKETS,
      strategy: STRATEGY,
    });

    console.log('the mismatches', counts.mismatches);

    expect(counts.mismatches.join(' ')).toContain('66');
  });
});
