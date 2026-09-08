import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AppModule } from '../../src/app.module';

   
                                      
  
                                                                                 
                                                                                        
                                                                                      
                                                
  
                                                                                           
                                                                                         
                                                                                           
                       
   

const applicationDirectory = resolve(__dirname, '..', '..');

                                              
const GROUPS = [
  'app-providers-core.ts',
  'app-providers-metering.ts',
  'app-providers-services.ts',
  'app-providers-jobs.ts',
  'app-providers-guards.ts',
];

describe("the application module's providers", () => {
  it('UT-OPS-26 serves the whole surface from the module', () => {
    console.log('the module', typeof AppModule.forService);

    expect(typeof AppModule.forService).toBe('function');
  });

  it('UT-OPS-26 keeps each group of providers in a module of its own', () => {
    for (const name of GROUPS) {
      const group = readFileSync(join(applicationDirectory, 'src', name), 'utf8');

      console.log('the group', name, group.length, 'characters');

      expect(group).toContain('export function providers(): Provider[]');
    }
  });

  it('UT-OPS-26 wires the service from every group', () => {
    const module = readFileSync(join(applicationDirectory, 'src', 'app.module.ts'), 'utf8');

    console.log('the module', module.slice(0, 300));

    expect(module).toContain('...coreProviders()');
    expect(module).toContain('...meteringProviders()');
    expect(module).toContain('...serviceProviders()');
    expect(module).toContain('...jobProviders()');
    expect(module).toContain('...guardProviders()');
  });

  it("UT-OPS-26 keeps the module under the project's own line limit", () => {
    const module = readFileSync(join(applicationDirectory, 'src', 'app.module.ts'), 'utf8');
    const lines = module.split('\n').length;

    console.log('the module', lines, 'lines');

    expect(lines).toBeLessThan(300);
  });
});
