import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { decideAdmission, planThatWouldCover } from '../../src/quota/admission';

   
                        
  
                                                                                               
                                                                                          
                                                                          
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe("the quota's refusals", () => {
  it('UT-OPS-22 offers the refusals through the rule it always did', () => {
    console.log('the rule', typeof decideAdmission, 'the plans', typeof planThatWouldCover);

    expect(typeof decideAdmission).toBe('function');
    expect(typeof planThatWouldCover).toBe('function');
  });

  it('UT-OPS-22 keeps the refusals in a module of their own', () => {
    const rule = readFileSync(join(applicationDirectory, 'src', 'quota', 'admission.ts'), 'utf8');
    const refusals = readFileSync(
      join(applicationDirectory, 'src', 'quota', 'admission-refusal.ts'),
      'utf8',
    );

    console.log('the refusals module', refusals.slice(0, 300));

    expect(refusals).toContain('export function allowanceRefusal');
    expect(refusals).toContain('export function budgetRefusal');
    expect(rule).toContain("} from './admission-refusal';");
  });

  it("UT-OPS-22 keeps the rule under the project's own line limit", () => {
    const rule = readFileSync(join(applicationDirectory, 'src', 'quota', 'admission.ts'), 'utf8');
    const lines = rule.split('\n').length;

    console.log('the rule', lines, 'lines');

    expect(lines).toBeLessThan(300);
  });
});
