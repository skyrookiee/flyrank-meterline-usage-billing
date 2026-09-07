import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                                            
  
                                                                                           
                                                                                             
                                                                                              
                                                                                             
                   
   

const applicationDirectory = resolve(__dirname, '..', '..');

const SCRIPTS = join(applicationDirectory, 'src', 'scripts');

                                                                        
const LIMIT = 300;

describe("the gate's wiring", () => {
  it("E2E-REL-60 keeps every one of its modules under the project's own line limit", () => {
    const over: string[] = [];

    for (const name of readdirSync(SCRIPTS)) {
      if (!name.endsWith('.ts')) {
        continue;
      }
      const lines = readFileSync(join(SCRIPTS, name), 'utf8').split('\n').length;
      if (lines > LIMIT) {
        over.push(`${name} is ${lines} lines`);
      }
    }

    console.log('the modules over the limit', over);

    expect(over).toEqual([]);
  });

  it("E2E-REL-60 keeps the gate's checks behind one door", () => {
    const entry = readFileSync(join(SCRIPTS, 'release-gate.ts'), 'utf8');

    console.log('the entry point', entry.slice(0, 400));

    expect(entry).toContain('checks(gathered)');
    expect(entry).toContain('deliveryChecks(gathered)');
    expect(entry).toContain('process.exitCode = main();');
  });

  it('E2E-REL-60 names the modules it is made of', () => {
    const modules = readdirSync(SCRIPTS)
      .filter((name) => name.startsWith('gate-'))
      .sort();

    console.log('the modules', modules);

    expect(modules).toEqual([
      'gate-checks-delivery.ts',
      'gate-checks.ts',
      'gate-facts-delivery-records.ts',
      'gate-facts-delivery.ts',
      'gate-facts-project.ts',
      'gate-facts.ts',
      'gate-paths.ts',
      'gate-readers-application.ts',
      'gate-readers.ts',
    ]);
  });
});
