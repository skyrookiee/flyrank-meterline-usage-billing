import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                                
  
                                                                                           
                                                                                           
                                                
  
                                                                                         
                                                          
  
                                                                                            
                                                                                
   

const applicationDirectory = resolve(__dirname, '..', '..');

                                 
const SPLITS = [
  'read-layer',
  'registration',
  'plan-catalogue',
  'metering-command',
  'meter-route',
  'usage-rollup',
  'migrations',
  'ai-billing',
];

describe("the integration specs' cases", () => {
  it("UT-OPS-37 keeps every one of the files under the project's own line limit", () => {
    const directory = join(applicationDirectory, 'test', 'integration');
    const over: string[] = [];

    for (const name of SPLITS) {
      for (const file of readdirSync(directory)) {
        if (!file.startsWith(`${name}-`) || !file.endsWith('.ts')) {
          continue;
        }
        const lines = readFileSync(join(directory, file), 'utf8').split('\n').length;
        if (lines > 300) {
          over.push(`${file} is ${lines} lines`);
        }
      }
    }

    console.log('the files over the limit', over);

    expect(over).toEqual([]);
  });

  it('UT-OPS-37 keeps the file each spec came from out of the way', () => {
    const directory = join(applicationDirectory, 'test', 'integration');
    const left: string[] = [];

    for (const name of SPLITS) {
      if (existsSync(join(directory, `${name}.spec.ts`))) {
        left.push(name);
      }
    }

    console.log('the files that are still whole', left);

    expect(left).toEqual([]);
  });

  it('UT-OPS-37 gives every spec its own values and its own service', () => {
    const directory = join(applicationDirectory, 'test', 'integration');
    const missing: string[] = [];

    for (const name of SPLITS) {
      if (!existsSync(join(directory, `${name}-fixtures.ts`))) {
        missing.push(`${name} has no values`);
      }
      if (!existsSync(join(directory, `${name}-setup.ts`))) {
        missing.push(`${name} has no service`);
      }
    }

    console.log('what is missing', missing);

    expect(missing).toEqual([]);
  });
});
