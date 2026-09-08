import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PaymentAdapter } from '../../src/payments/payment-adapter';

   
                                
  
                                                                                          
                                                                                        
                                                         
  
                                                                                        
                                       
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe('the payment provider adapter', () => {
  it('UT-OPS-29 offers the adapter through the module it always came from', () => {
    console.log('the adapter', typeof PaymentAdapter);

    expect(typeof PaymentAdapter).toBe('function');
  });

  it('UT-OPS-29 keeps the envelope, the transport and the adapter apart', () => {
    const adapter = readFileSync(
      join(applicationDirectory, 'src', 'payments', 'payment-adapter.ts'),
      'utf8',
    );
    const envelope = readFileSync(
      join(applicationDirectory, 'src', 'payments', 'payment-envelope.ts'),
      'utf8',
    );
    const transport = readFileSync(
      join(applicationDirectory, 'src', 'payments', 'payment-transport.ts'),
      'utf8',
    );

    console.log('the envelope module', envelope.slice(0, 240));

    expect(envelope).toContain('export function checkoutBody');
    expect(envelope).toContain('export function readSession');
    expect(transport).toContain('export function transportFault');
    expect(adapter).toContain('export class PaymentAdapter');
    expect(adapter).toContain("from './payment-envelope'");
    expect(adapter).toContain("from './payment-transport'");
  });

  it("UT-OPS-29 keeps every one of the three under the project's own line limit", () => {
    for (const name of ['payment-adapter.ts', 'payment-envelope.ts', 'payment-transport.ts']) {
      const lines = readFileSync(join(applicationDirectory, 'src', 'payments', name), 'utf8').split(
        '\n',
      ).length;

      console.log(name, lines, 'lines');

      expect(lines).toBeLessThan(300);
    }
  });
});
