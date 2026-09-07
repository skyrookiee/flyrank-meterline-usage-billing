import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { RULES, expectation, remedy } from '../../src/config/contract';

   
                              
  
                                                                                            
                                                                                             
                                                                                           
                                      
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe("the configuration's advice", () => {
  it('UT-OPS-18 offers the advice through the contract it always did', () => {
    const rule = RULES.find((candidate) => candidate.name === 'PORT');

    console.log('the rule', rule);

    expect(rule).toBeDefined();
    expect(expectation(rule!)).toBe('an integer between 1 and 65535');
    expect(remedy(rule!)).toBe('Set PORT to an integer between 1 and 65535.');
  });

  it('UT-OPS-18 keeps the advice in a module of its own', () => {
    const contract = readFileSync(
      join(applicationDirectory, 'src', 'config', 'contract.ts'),
      'utf8',
    );
    const advice = readFileSync(
      join(applicationDirectory, 'src', 'config', 'contract-advice.ts'),
      'utf8',
    );

    console.log('the advice module', advice.slice(0, 300));

    expect(contract).toContain("export { expectation, remedy } from './contract-advice';");
    expect(advice).toContain('export function expectation');
    expect(advice).toContain('export function remedy');
  });

  it("UT-OPS-18 keeps the contract under the project's own line limit", () => {
    const contract = readFileSync(
      join(applicationDirectory, 'src', 'config', 'contract.ts'),
      'utf8',
    );
    const lines = contract.split('\n').length;

    console.log('the contract', lines, 'lines');

    expect(lines).toBeLessThan(300);
  });
});
