import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ProviderEventEffects } from '../../src/payments/provider-event-effects';

   
                                
  
                                                                                      
                                                                                           
                                                            
  
                                                                                        
                                           
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe("the provider's event effects", () => {
  it('UT-OPS-27 offers the effects through the module they always came from', () => {
    console.log('the effects', typeof ProviderEventEffects);

    expect(typeof ProviderEventEffects).toBe('function');
  });

  it('UT-OPS-27 keeps the subject, the store and the effects apart', () => {
    const effects = readFileSync(
      join(applicationDirectory, 'src', 'payments', 'provider-event-effects.ts'),
      'utf8',
    );
    const subject = readFileSync(
      join(applicationDirectory, 'src', 'payments', 'provider-event-subject.ts'),
      'utf8',
    );
    const store = readFileSync(
      join(applicationDirectory, 'src', 'payments', 'provider-event-subscription.ts'),
      'utf8',
    );

    console.log('the subject module', subject.slice(0, 240));

    expect(subject).toContain('export function readSubject');
    expect(store).toContain('export class SubscriptionStore');
    expect(effects).toContain('export class ProviderEventEffects');
    expect(effects).toContain("from './provider-event-subscription'");
    expect(effects).toContain("from './provider-event-subject'");
  });

  it("UT-OPS-27 keeps every one of the three under the project's own line limit", () => {
    for (const name of [
      'provider-event-effects.ts',
      'provider-event-subject.ts',
      'provider-event-subscription.ts',
    ]) {
      const lines = readFileSync(join(applicationDirectory, 'src', 'payments', name), 'utf8').split(
        '\n',
      ).length;

      console.log(name, lines, 'lines');

      expect(lines).toBeLessThan(300);
    }
  });
});
