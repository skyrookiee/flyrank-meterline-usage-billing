   
                                                          
  
                                                                                       
                                                                                          
                                     
   

import type { Provider } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { APP_GUARD } from '@nestjs/core';
import { ErrorContractFilter } from './errors/error-contract.filter';
import { RequestIdMiddleware } from './http/request-id.middleware';
import { AuthenticationGuard } from './identity/authentication.guard';

   
                                   
  
                                                       
   
export function providers(): Provider[] {
  return [
    {
      provide: APP_GUARD,
      useClass: AuthenticationGuard,
    },
    RequestIdMiddleware,
    ErrorContractFilter,
    { provide: APP_FILTER, useExisting: ErrorContractFilter },
  ];
}
