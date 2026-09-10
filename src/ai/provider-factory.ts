   
                                        
  
                                                                                 
                                                                                      
                                 
   

import type { ServiceConfiguration } from '../config/configuration';
import { ProviderAdapter } from './provider-adapter';
import type { AiProviderPort } from './provider-port';
import { SimulatedAiProvider } from './simulator';
import { normaliseUsage } from './usage-normaliser';

export function aiProvider(configuration: ServiceConfiguration): AiProviderPort {
  if (configuration.aiMode === 'simulate') {
    return new SimulatedAiProvider();
  }

  return new ProviderAdapter(configuration, (section, surface) => {
    const outcome = normaliseUsage(section, surface);
    return outcome.accepted ? outcome.report : null;
  });
}
