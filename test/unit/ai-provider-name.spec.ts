import type { ServiceConfiguration } from '../../src/config/configuration';
import { providerName } from '../../src/ai/generate-action';

   
                                                   
  
                                                                                          
                                                         
   

function configuration(overrides: Partial<ServiceConfiguration>): ServiceConfiguration {
  return {
    aiMode: 'simulate',
    openaiBaseUrl: 'https://api.openai.com/v1',
    ...overrides,
  } as ServiceConfiguration;
}

describe('the provider attribution', () => {
  it('names the simulator rather than the configured host', () => {
    expect(providerName(configuration({ aiMode: 'simulate' }))).toBe('simulated');
  });

  it('names the configured host on the live path', () => {
    expect(providerName(configuration({ aiMode: 'live' }))).toBe('api.openai.com');
  });

  it('says unconfigured when a live provider has no address', () => {
    expect(providerName(configuration({ aiMode: 'live', openaiBaseUrl: undefined }))).toBe(
      'unconfigured',
    );
  });
});
