import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                            
  
                                                                                         
                                                                                           
                        
  
                                                                                            
                                                                     
   

const applicationDirectory = resolve(__dirname, '..', '..');

                                             
const MODULES = [
  'usage-schema-fixtures.ts',
  'usage-schema-writes.ts',
  'usage-schema-catalogue.spec.ts',
  'usage-schema-plan.spec.ts',
  'usage-schema-ledger.spec.ts',
  'usage-schema-rollup.spec.ts',
];

describe("the usage schema's cases", () => {
  it('UT-OPS-32 states the columns and the plans in one place', () => {
    const fixtures = readFileSync(
      join(applicationDirectory, 'test', 'integration', 'usage-schema-fixtures.ts'),
      'utf8',
    );

    console.log('the fixtures module', fixtures.slice(0, 240));

    expect(fixtures).toContain('export const PLANS_COLUMNS');
    expect(fixtures).toContain('export const USAGE_EVENTS_COLUMNS');
    expect(fixtures).toContain('export const FREE_PLAN');
  });

  it('UT-OPS-32 makes the writes in one place', () => {
    const writes = readFileSync(
      join(applicationDirectory, 'test', 'integration', 'usage-schema-writes.ts'),
      'utf8',
    );

    console.log('the writes module', writes.slice(0, 240));

    expect(writes).toContain('export function startSchemaFixture');
    expect(writes).toContain('export async function stopSchemaFixture');
    expect(writes).toContain('export async function migratedDatabase');
  });

  it("UT-OPS-32 keeps every one of the six under the project's own line limit", () => {
    for (const name of MODULES) {
      const lines = readFileSync(
        join(applicationDirectory, 'test', 'integration', name),
        'utf8',
      ).split('\n').length;

      console.log(name, lines, 'lines');

      expect(lines).toBeLessThan(300);
    }
  });

  it('UT-OPS-32 keeps no file of the old size', () => {
    const directory = join(applicationDirectory, 'test', 'integration');

    console.log('the old file is gone');

    expect(existsSync(join(directory, 'usage-schema.spec.ts'))).toBe(false);
  });
});
