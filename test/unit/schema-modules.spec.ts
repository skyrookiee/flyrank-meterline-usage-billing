import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                                           
  
                                                                                        
                                                                                          
                                                     
  
                                                                                          
                                                                      
   

const applicationDirectory = resolve(__dirname, '..', '..');

                                             
const MODULES = [
  'schema-fixtures.ts',
  'schema-writes.ts',
  'schema-catalogue.spec.ts',
  'schema-rows.spec.ts',
  'schema-refusals.spec.ts',
  'schema-provenance.spec.ts',
];

describe("the tenancy and identity schema's cases", () => {
  it('UT-OPS-34 states the columns in one place', () => {
    const fixtures = readFileSync(
      join(applicationDirectory, 'test', 'integration', 'schema-fixtures.ts'),
      'utf8',
    );

    console.log('the fixtures module', fixtures.slice(0, 240));

    expect(fixtures).toContain('export const TENANTS_COLUMNS');
    expect(fixtures).toContain('export const USERS_COLUMNS');
  });

  it('UT-OPS-34 makes the writes in one place', () => {
    const writes = readFileSync(
      join(applicationDirectory, 'test', 'integration', 'schema-writes.ts'),
      'utf8',
    );

    console.log('the writes module', writes.slice(0, 240));

    expect(writes).toContain('export function startSchemaFixture');
    expect(writes).toContain('export async function stopSchemaFixture');
  });

  it("UT-OPS-34 keeps every one of the six under the project's own line limit", () => {
    for (const name of MODULES) {
      const lines = readFileSync(
        join(applicationDirectory, 'test', 'integration', name),
        'utf8',
      ).split('\n').length;

      console.log(name, lines, 'lines');

      expect(lines).toBeLessThan(300);
    }
  });

  it('UT-OPS-34 keeps no file of the old size', () => {
    const directory = join(applicationDirectory, 'test', 'integration');

    console.log('the old file is gone');

    expect(existsSync(join(directory, 'schema.spec.ts'))).toBe(false);
  });
});
