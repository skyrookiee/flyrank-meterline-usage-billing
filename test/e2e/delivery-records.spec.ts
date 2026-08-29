import { deliveryRecords } from '../../src/release/release-gate';

   
                        
  
                                                                                              
                                                                                            
                    
   

function ledger(rows: readonly [string, string, number, string][]): string {
  return [
    '| Increment | Title | Level | Status | Depends on | Commit | Evidence | Issues |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(
      ([increment, title, level, depends]) =>
        `| ${increment} | ${title} | ${level} | done | ${depends} | \`abc1234\` | evidence | none |`,
    ),
  ].join('\n');
}

function ticket(
  increment: string,
  title: string,
  label: string,
  level: number,
  depends: string,
): string {
  return [
    `# ${increment} · ${title}`,
    '',
    '## A. Ticket identity',
    '',
    `- **Increment ID:** ${increment}`,
    `- **Title:** ${title}`,
    `- **${label}:** ${level}`,
    `- **Depends on:** ${depends}`,
    '',
  ].join('\n');
}

describe('the delivery records', () => {
  it('E2E-REL-14 passes when the ledger and the tickets agree', () => {
    const records = deliveryRecords({
      ledger: ledger([['CAP-001', 'A thing', 3, 'CAP-002']]),
      tickets: [
        {
          increment: 'CAP-001',
          text: ticket('CAP-001', 'A thing', 'Sprint', 3, 'CAP-002 (the other thing)'),
        },
      ],
    });

    console.log('the mismatches', records.mismatches);

    expect(records.increments).toBe(1);
    expect(records.mismatches).toEqual([]);
  });

  it('E2E-REL-14 reports a row whose title differs from its ticket', () => {
    const records = deliveryRecords({
      ledger: ledger([['CAP-001', 'One thing', 3, 'CAP-002']]),
      tickets: [
        { increment: 'CAP-001', text: ticket('CAP-001', 'Another thing', 'Sprint', 3, 'CAP-002') },
      ],
    });

    console.log('the mismatches', records.mismatches);

    expect(records.mismatches.join(' ')).toContain('CAP-001');
    expect(records.mismatches.join(' ')).toContain('One thing');
    expect(records.mismatches.join(' ')).toContain('Another thing');
  });

  it('E2E-REL-14 reports a row whose dependencies differ from its ticket', () => {
    const records = deliveryRecords({
      ledger: ledger([['CAP-001', 'A thing', 3, 'CAP-002']]),
      tickets: [
        {
          increment: 'CAP-001',
          text: ticket('CAP-001', 'A thing', 'Sprint', 3, 'CAP-002, CAP-003'),
        },
      ],
    });

    console.log('the mismatches', records.mismatches);

    expect(records.mismatches.join(' ')).toContain('CAP-001');
    expect(records.mismatches.join(' ')).toContain('CAP-003');
  });

  it('E2E-REL-14 reports a row whose level differs from its ticket', () => {
    const records = deliveryRecords({
      ledger: ledger([['CAP-001', 'A thing', 3, 'CAP-002']]),
      tickets: [
        { increment: 'CAP-001', text: ticket('CAP-001', 'A thing', 'Sprint', 4, 'CAP-002') },
      ],
    });

    console.log('the mismatches', records.mismatches);

    expect(records.mismatches.join(' ')).toContain('CAP-001');
  });

  it('E2E-REL-14 reads a ticket that states its level under another name', () => {
    const records = deliveryRecords({
      ledger: ledger([['CAP-001', 'A thing', 3, 'CAP-002']]),
      tickets: [
        {
          increment: 'CAP-001',
          text: ticket('CAP-001', 'A thing', 'Maturity level', 3, 'CAP-002'),
        },
      ],
    });

    console.log('the mismatches', records.mismatches);

    expect(records.mismatches).toEqual([]);
  });

  it('E2E-REL-14 reports an increment the ledger holds and the ticket does not', () => {
    const records = deliveryRecords({
      ledger: ledger([['CAP-001', 'A thing', 3, 'CAP-002']]),
      tickets: [],
    });

    console.log('the mismatches', records.mismatches);

    expect(records.mismatches.join(' ')).toContain('CAP-001');
  });
});
