import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ApplicationProcess } from '../../src/startup/application-process';

   
                                                             
  
                                                                                            
                                                                                        
                                                                                        
                                        
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe("the startup program's phases", () => {
  it('UT-OPS-25 offers the application through the module of its own', () => {
    console.log('the application', typeof ApplicationProcess);

    expect(typeof ApplicationProcess).toBe('function');
  });

  it('UT-OPS-25 keeps the phases and the application in modules of their own', () => {
    const program = readFileSync(join(applicationDirectory, 'src', 'startup', 'main.ts'), 'utf8');
    const phases = readFileSync(
      join(applicationDirectory, 'src', 'startup', 'startup-phases.ts'),
      'utf8',
    );
    const lifecycle = readFileSync(
      join(applicationDirectory, 'src', 'startup', 'application-process.ts'),
      'utf8',
    );

    console.log('the phases module', phases.slice(0, 260));

    expect(phases).toContain('export async function clusterPhase');
    expect(phases).toContain('export function applicationPhase');
    expect(lifecycle).toContain('export class ApplicationProcess');
    expect(program).toContain("from './startup-phases'");
    expect(program).toContain("from './application-process'");
  });

  it("UT-OPS-25 keeps the program under the project's own line limit", () => {
    const program = readFileSync(join(applicationDirectory, 'src', 'startup', 'main.ts'), 'utf8');
    const lines = program.split('\n').length;

    console.log('the program', lines, 'lines');

    expect(lines).toBeLessThan(300);
  });
});
