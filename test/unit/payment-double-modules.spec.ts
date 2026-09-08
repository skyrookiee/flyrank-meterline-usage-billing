import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PaymentDouble, DOUBLE_SESSION } from '../../test/helpers/payment-double';

   
                      
  
                                                                                         
                                                                                 
  
                                                                                       
                                       
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe('the payment double', () => {
  it('UT-OPS-31 offers the double and its answers through the module they always came from', () => {
    console.log('the double', typeof PaymentDouble, 'the answer', typeof DOUBLE_SESSION);

    expect(typeof PaymentDouble).toBe('function');
    expect(typeof DOUBLE_SESSION).toBe('object');
  });

  it('UT-OPS-31 keeps the answers, the readers and the double apart', () => {
    const double = readFileSync(
      join(applicationDirectory, 'test', 'helpers', 'payment-double.ts'),
      'utf8',
    );
    const answers = readFileSync(
      join(applicationDirectory, 'test', 'helpers', 'payment-double-answers.ts'),
      'utf8',
    );
    const readers = readFileSync(
      join(applicationDirectory, 'test', 'helpers', 'payment-double-readers.ts'),
      'utf8',
    );

    console.log('the answers module', answers.slice(0, 220));

    expect(answers).toContain('export const DOUBLE_SESSION');
    expect(readers).toContain('export function recorded');
    expect(double).toContain('export class PaymentDouble');
    expect(double).toContain("from './payment-double-answers'");
    expect(double).toContain("from './payment-double-readers'");
  });

  it("UT-OPS-31 keeps every one of the three under the project's own line limit", () => {
    for (const name of [
      'payment-double.ts',
      'payment-double-answers.ts',
      'payment-double-readers.ts',
    ]) {
      const lines = readFileSync(join(applicationDirectory, 'test', 'helpers', name), 'utf8').split(
        '\n',
      ).length;

      console.log(name, lines, 'lines');

      expect(lines).toBeLessThan(300);
    }
  });
});
