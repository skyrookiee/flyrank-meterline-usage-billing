import { afterEach } from '@jest/globals';
import { armNetworkGuard, networkViolations, resetNetworkGuard } from './helpers/network-guard';

   
                                   
  
                                                                                              
                                                                  
  
                                                                                               
                                                                                             
                             
   

armNetworkGuard();

afterEach(() => {
  const refused = networkViolations();
  resetNetworkGuard();

  if (refused.length > 0) {
    const attempts = refused
      .map((violation) => `${violation.transport} to ${violation.destination}`)
      .join(', ');

    throw new Error(`The network guard refused ${attempts}.`);
  }
});
