import { incrementEstimates } from '../../src/release/release-gate';

   
                                 
  
                                                                                              
                                                                                                
                 
   

function ticket(increment: string, level: number, days: string): string {
  return [
    `# ${increment} · A thing`,
    '',
    '## A. Ticket identity',
    '',
    `- **Increment ID:** ${increment}`,
    `- **Maturity level:** ${level}`,
    `- **Estimated effort:** ${days} ideal days`,
  ].join('\n');
}

function plan(rows: readonly string[]): string {
  return [
    '  Level   Sprint   Theme   Effort   Increments  ',
    ' --- --- --- --- --- ',
    ...rows,
    '',
  ].join('\n');
}

function document(level: number, total: string): string {
  return [
    `# 0${level} · Sprint ${level} — A level`,
    '',
    '## 13. Exit conditions',
    '',
    `The level is finished when \`npm run build\` and \`npm run test:all\` pass. Total effort: ${total} ideal days of increment work.`,
  ].join('\n');
}

const TICKETS = [
  { increment: 'CAP-001', text: ticket('CAP-001', 0, '1.0') },
  { increment: 'CAP-002', text: ticket('CAP-002', 0, '2.0') },
];

const PLAN = plan(['  0   0   A level   3.0   2  ']);

const DOCUMENTS = [{ name: 'sprint-00', text: document(0, '3.0') }];

describe('the effort the project states', () => {
  it('E2E-REL-34 passes when the estimates and the totals agree', () => {
    const estimates = incrementEstimates({ tickets: TICKETS, plan: PLAN, documents: DOCUMENTS });

    console.log('the mismatches', estimates.mismatches);

    expect(estimates.mismatches).toEqual([]);
  });

  it('E2E-REL-34 reports an estimate outside half a day and three days', () => {
    const estimates = incrementEstimates({
      tickets: [...TICKETS, { increment: 'CAP-003', text: ticket('CAP-003', 0, '4.0') }],
      plan: PLAN,
      documents: DOCUMENTS,
    });

    console.log('the mismatches', estimates.mismatches);

    expect(estimates.mismatches.join(' ')).toContain('CAP-003');
  });

  it('E2E-REL-34 reports a level row that is not the sum of its increments', () => {
    const estimates = incrementEstimates({
      tickets: TICKETS,
      plan: plan(['  0   0   A level   4.0   2  ']),
      documents: DOCUMENTS,
    });

    console.log('the mismatches', estimates.mismatches);

    expect(estimates.mismatches.join(' ')).toContain('4');
  });

  it('E2E-REL-34 reports a sprint document whose total is not the sum', () => {
    const estimates = incrementEstimates({
      tickets: TICKETS,
      plan: PLAN,
      documents: [{ name: 'sprint-00', text: document(0, '2.5') }],
    });

    console.log('the mismatches', estimates.mismatches);

    expect(estimates.mismatches.join(' ')).toContain('2.5');
  });
});
