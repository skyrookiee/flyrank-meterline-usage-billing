import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { dimensionReport, summarise } from '../../src/reporting/usage-report';

   
                                       
  
                                                                                            
                                                                                             
                                                                                          
        
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe("the usage report's shapes and terms", () => {
  it('UT-OPS-23 offers the terms through the report it always did', () => {
    console.log('the report', typeof dimensionReport, 'the terms', typeof summarise);

    expect(typeof dimensionReport).toBe('function');
    expect(typeof summarise).toBe('function');
  });

  it('UT-OPS-23 keeps the shapes and the terms in modules of their own', () => {
    const report = readFileSync(
      join(applicationDirectory, 'src', 'reporting', 'usage-report.ts'),
      'utf8',
    );
    const shapes = readFileSync(
      join(applicationDirectory, 'src', 'reporting', 'usage-report-types.ts'),
      'utf8',
    );
    const terms = readFileSync(
      join(applicationDirectory, 'src', 'reporting', 'usage-report-terms.ts'),
      'utf8',
    );

    console.log('the shapes module', shapes.slice(0, 240));

    expect(shapes).toContain('export interface UsageReportBody');
    expect(terms).toContain('export function dimensionReport');
    expect(report).toContain("export * from './usage-report-types';");
    expect(report).toContain("export * from './usage-report-terms';");
  });

  it("UT-OPS-23 keeps the report under the project's own line limit", () => {
    const report = readFileSync(
      join(applicationDirectory, 'src', 'reporting', 'usage-report.ts'),
      'utf8',
    );
    const lines = report.split('\n').length;

    console.log('the report', lines, 'lines');

    expect(lines).toBeLessThan(300);
  });
});
