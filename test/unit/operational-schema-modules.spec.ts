import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                                  
  
                                                                                        
                                                                                           
                                                    
  
                                                                                          
                                                                      
   

const applicationDirectory = resolve(__dirname, '..', '..');

                                             
const MODULES = [
  'operational-schema-fixtures.ts',
  'operational-schema-writes.ts',
  'operational-schema-catalogue.spec.ts',
  'operational-schema-receipt.spec.ts',
  'operational-schema-jobs.spec.ts',
  'operational-schema-issues.spec.ts',
  'operational-schema-alerts.spec.ts',
  'operational-schema-provenance.spec.ts',
];

describe("the operational schema's cases", () => {
  it('UT-OPS-33 states the columns in one place', () => {
    const fixtures = readFileSync(
      join(applicationDirectory, 'test', 'integration', 'operational-schema-fixtures.ts'),
      'utf8',
    );

    console.log('the fixtures module', fixtures.slice(0, 240));

    expect(fixtures).toContain('export const PROVIDER_EVENTS_COLUMNS');
    expect(fixtures).toContain('export const JOB_RUNS_COLUMNS');
    expect(fixtures).toContain('export const ALERTS_COLUMNS');
  });

  it('UT-OPS-33 makes the writes in one place', () => {
    const writes = readFileSync(
      join(applicationDirectory, 'test', 'integration', 'operational-schema-writes.ts'),
      'utf8',
    );

    console.log('the writes module', writes.slice(0, 240));

    expect(writes).toContain('export function startSchemaFixture');
    expect(writes).toContain('export async function stopSchemaFixture');
  });

  it("UT-OPS-33 keeps every one of the eight under the project's own line limit", () => {
    for (const name of MODULES) {
      const lines = readFileSync(
        join(applicationDirectory, 'test', 'integration', name),
        'utf8',
      ).split('\n').length;

      console.log(name, lines, 'lines');

      expect(lines).toBeLessThan(300);
    }
  });

  it('UT-OPS-33 keeps no file of the old size', () => {
    const directory = join(applicationDirectory, 'test', 'integration');

    console.log('the old file is gone');

    expect(existsSync(join(directory, 'operational-schema.spec.ts'))).toBe(false);
  });
});
