import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                             
  
                                                                                           
                                                                                       
                        
  
                                                                                      
                                                                                     
   

const applicationDirectory = resolve(__dirname, '..', '..');

                                             
const MODULES = [
  'usage-listing-fixtures.ts',
  'usage-listing-setup.ts',
  'usage-listing-it-mtr-07.spec.ts',
  'usage-listing-cases-a.spec.ts',
  'usage-listing-cases-b.spec.ts',
];

describe("the usage listing's cases", () => {
  it('UT-OPS-36 states the values the cases name in one place', () => {
    const fixtures = readFileSync(
      join(applicationDirectory, 'test', 'integration', 'usage-listing-fixtures.ts'),
      'utf8',
    );

    console.log('the fixtures module', fixtures.slice(0, 240));

    expect(fixtures).toContain('export const SIGNING_SECRET');
    expect(fixtures).toContain('export const LIFETIME');
  });

  it('UT-OPS-36 holds the service and the helpers in one place', () => {
    const setup = readFileSync(
      join(applicationDirectory, 'test', 'integration', 'usage-listing-setup.ts'),
      'utf8',
    );

    console.log('the setup module', setup.slice(0, 240));

    expect(setup).toContain('export async function startFixture');
    expect(setup).toContain('export async function stopFixture');
  });

  it("UT-OPS-36 keeps every one of the five under the project's own line limit", () => {
    for (const name of MODULES) {
      const lines = readFileSync(
        join(applicationDirectory, 'test', 'integration', name),
        'utf8',
      ).split('\n').length;

      console.log(name, lines, 'lines');

      expect(lines).toBeLessThan(300);
    }
  });

  it('UT-OPS-36 keeps no file of the old size', () => {
    const directory = join(applicationDirectory, 'test', 'integration');

    console.log('the old file is gone');

    expect(existsSync(join(directory, 'usage-listing.spec.ts'))).toBe(false);
  });
});
