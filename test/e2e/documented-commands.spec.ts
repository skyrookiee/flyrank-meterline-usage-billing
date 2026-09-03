import { documentedCommands } from '../../src/release/release-gate';

   
                                   
  
                                                                                              
                                                                                        
   

const SCRIPTS = ['build', 'test:unit', 'live:check'];

describe('the commands the documents name', () => {
  it('E2E-REL-37 passes a document that names commands the application has', () => {
    const commands = documentedCommands({
      documents: [{ name: 'the strategy', text: 'Run `npm run build` and `npm run live:check`.' }],
      scripts: SCRIPTS,
    });

    console.log('the mismatches', commands.mismatches);

    expect(commands.mismatches).toEqual([]);
  });

  it('E2E-REL-37 reports a command the application does not have', () => {
    const commands = documentedCommands({
      documents: [{ name: 'the strategy', text: 'Run `npm run test:live`.' }],
      scripts: SCRIPTS,
    });

    console.log('the mismatches', commands.mismatches);

    expect(commands.mismatches.join(' ')).toContain('test:live');
    expect(commands.mismatches.join(' ')).toContain('the strategy');
  });

  it("E2E-REL-37 leaves npm's own commands alone", () => {
    const commands = documentedCommands({
      documents: [{ name: 'the runbook', text: 'Run `npm ci` and `npm install` first.' }],
      scripts: SCRIPTS,
    });

    console.log('the mismatches', commands.mismatches);

    expect(commands.mismatches).toEqual([]);
  });

  it('E2E-REL-37 leaves a quoted command alone', () => {
    const commands = documentedCommands({
      documents: [
        {
          name: 'the audit',
          text: '> `npm run test:live`\n\nThe application calls it `npm run build`.',
        },
      ],
      scripts: SCRIPTS,
    });

    console.log('the mismatches', commands.mismatches);

    expect(commands.mismatches).toEqual([]);
  });
});
