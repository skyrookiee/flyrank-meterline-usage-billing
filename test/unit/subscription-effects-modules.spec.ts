import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                                   
  
                                                                                           
                                                                                           
                        
  
                                                                                      
                                                                                     
   

const applicationDirectory = resolve(__dirname, '..', '..');

                                             
const MODULES = [
  'subscription-effects-fixtures.ts',
  'subscription-effects-setup.ts',
  'subscription-effects-it-sub-02.spec.ts',
  'subscription-effects-it-sub-07.spec.ts',
  'subscription-effects-it-sub-04.spec.ts',
];

describe("the subscription effects' cases", () => {
  it('UT-OPS-35 states the values the cases name in one place', () => {
    const fixtures = readFileSync(
      join(applicationDirectory, 'test', 'integration', 'subscription-effects-fixtures.ts'),
      'utf8',
    );

    console.log('the fixtures module', fixtures.slice(0, 240));

    expect(fixtures).toContain('export const SIGNING_SECRET');
    expect(fixtures).toContain('export const PERIOD_START');
  });

  it('UT-OPS-35 holds the service and the helpers in one place', () => {
    const setup = readFileSync(
      join(applicationDirectory, 'test', 'integration', 'subscription-effects-setup.ts'),
      'utf8',
    );

    console.log('the setup module', setup.slice(0, 240));

    expect(setup).toContain('export async function startFixture');
    expect(setup).toContain('export async function stopFixture');
    expect(setup).toContain('export async function createTenant');
  });

  it("UT-OPS-35 keeps every one of the five under the project's own line limit", () => {
    for (const name of MODULES) {
      const lines = readFileSync(
        join(applicationDirectory, 'test', 'integration', name),
        'utf8',
      ).split('\n').length;

      console.log(name, lines, 'lines');

      expect(lines).toBeLessThan(300);
    }
  });

  it('UT-OPS-35 keeps no file of the old size', () => {
    const directory = join(applicationDirectory, 'test', 'integration');

    console.log('the old file is gone');

    expect(existsSync(join(directory, 'subscription-effects.spec.ts'))).toBe(false);
  });
});
