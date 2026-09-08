import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ProviderDouble, responsesPayload } from '../../test/helpers/provider-double';

   
                       
  
                                                                                        
                                                                                          
  
                                                                                       
                                       
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe('the provider double', () => {
  it('UT-OPS-30 offers the double and its payloads through the module they always came from', () => {
    console.log('the double', typeof ProviderDouble, 'the payload', typeof responsesPayload);

    expect(typeof ProviderDouble).toBe('function');
    expect(typeof responsesPayload).toBe('function');
  });

  it('UT-OPS-30 keeps the payloads, the readers and the double apart', () => {
    const double = readFileSync(
      join(applicationDirectory, 'test', 'helpers', 'provider-double.ts'),
      'utf8',
    );
    const payloads = readFileSync(
      join(applicationDirectory, 'test', 'helpers', 'provider-double-payloads.ts'),
      'utf8',
    );
    const readers = readFileSync(
      join(applicationDirectory, 'test', 'helpers', 'provider-double-readers.ts'),
      'utf8',
    );

    console.log('the payloads module', payloads.slice(0, 220));

    expect(payloads).toContain('export function responsesPayload');
    expect(readers).toContain('export function recorded');
    expect(double).toContain('export class ProviderDouble');
    expect(double).toContain("from './provider-double-payloads'");
    expect(double).toContain("from './provider-double-readers'");
  });

  it("UT-OPS-30 keeps every one of the three under the project's own line limit", () => {
    for (const name of [
      'provider-double.ts',
      'provider-double-payloads.ts',
      'provider-double-readers.ts',
    ]) {
      const lines = readFileSync(join(applicationDirectory, 'test', 'helpers', name), 'utf8').split(
        '\n',
      ).length;

      console.log(name, lines, 'lines');

      expect(lines).toBeLessThan(300);
    }
  });
});
