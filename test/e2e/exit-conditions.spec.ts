import { exitConditions } from '../../src/release/release-gate';

   
                                      
  
                                                                                             
                                                                                              
              
   

function document(commands: readonly string[]): string {
  return [
    '# 00 · Sprint 0 — A level',
    '',
    '## 13. Exit conditions',
    '',
    'The level is finished when every command below passes.',
    '',
    ...commands.map((command) => `- \`${command}\` passes.`),
    '',
    '## 14. Risks and how each is contained',
  ].join('\n');
}

describe('the exit condition of every sprint', () => {
  it('E2E-REL-36 passes a document whose exit condition names commands', () => {
    const exits = exitConditions({
      documents: [{ name: 'sprint-00', text: document(['npm run build', 'npm run test:all']) }],
    });

    console.log('the mismatches', exits.mismatches);

    expect(exits.mismatches).toEqual([]);
  });

  it('E2E-REL-36 reports a document whose exit condition names no command', () => {
    const exits = exitConditions({ documents: [{ name: 'sprint-00', text: document([]) }] });

    console.log('the mismatches', exits.mismatches);

    expect(exits.mismatches.join(' ')).toContain('sprint-00');
  });

  it('E2E-REL-36 reports a document that names no exit condition at all', () => {
    const exits = exitConditions({
      documents: [
        { name: 'sprint-00', text: '# 00 · Sprint 0 — A level\n\n## 1. Something else\n' },
      ],
    });

    console.log('the mismatches', exits.mismatches);

    expect(exits.mismatches.join(' ')).toContain('sprint-00');
  });
});
