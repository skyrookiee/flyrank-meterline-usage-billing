import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ProviderAdapter, correlationIdentifier } from '../../src/ai/provider-adapter';

   
                           
  
                                                                                        
                                                                                           
                                                                        
  
                                                                                        
                                       
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe('the AI provider adapter', () => {
  it('UT-OPS-28 offers the adapter through the module it always came from', () => {
    console.log(
      'the adapter',
      typeof ProviderAdapter,
      'the identifier',
      correlationIdentifier('r', 't'),
    );

    expect(typeof ProviderAdapter).toBe('function');
    expect(correlationIdentifier('r', 't')).toHaveLength(32);
  });

  it('UT-OPS-28 keeps the envelope, the transport and the adapter apart', () => {
    const adapter = readFileSync(
      join(applicationDirectory, 'src', 'ai', 'provider-adapter.ts'),
      'utf8',
    );
    const envelope = readFileSync(
      join(applicationDirectory, 'src', 'ai', 'provider-envelope.ts'),
      'utf8',
    );
    const transport = readFileSync(
      join(applicationDirectory, 'src', 'ai', 'provider-transport.ts'),
      'utf8',
    );

    console.log('the envelope module', envelope.slice(0, 240));

    expect(envelope).toContain('export function readEnvelope');
    expect(transport).toContain('export function transportFault');
    expect(adapter).toContain('export class ProviderAdapter');
    expect(adapter).toContain("from './provider-envelope'");
    expect(adapter).toContain("from './provider-transport'");
  });

  it("UT-OPS-28 keeps every one of the three under the project's own line limit", () => {
    for (const name of ['provider-adapter.ts', 'provider-envelope.ts', 'provider-transport.ts']) {
      const lines = readFileSync(join(applicationDirectory, 'src', 'ai', name), 'utf8').split(
        '\n',
      ).length;

      console.log(name, lines, 'lines');

      expect(lines).toBeLessThan(300);
    }
  });
});
