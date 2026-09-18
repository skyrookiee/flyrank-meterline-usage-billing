   
                          
  
                                                                                     
                                                                                       
   

import { DynamicModule } from '@nestjs/common';
import { MiddlewareConsumer } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { RequestMethod } from '@nestjs/common';
import type { NestModule } from '@nestjs/common';
import type { ServiceConfiguration } from './config/configuration';
import { SERVICE_CONFIGURATION } from './config/configuration';
import { HealthModule } from './health/health.module';
import { RequestIdMiddleware } from './http/request-id.middleware';
import { servedControllers } from './app-controllers';
import { providers as coreProviders } from './app-providers-core';
import { providers as guardProviders } from './app-providers-guards';
import { providers as invoicingProviders } from './app-providers-invoicing';
import { providers as jobProviders } from './app-providers-jobs';
import { providers as meteringProviders } from './app-providers-metering';
import { providers as serviceProviders } from './app-providers-services';

   
                          
  
                                                                                    
                                                                                     
                                                               
   
@Module({})
export class AppModule implements NestModule {
     
                                                            
    
                                                                                   
                                                                                          
                                                                         
     
  static forService(
    config: ServiceConfiguration,
    options: { readonly scheduler?: boolean } = {},
  ): DynamicModule {
    return {
      module: AppModule,
      imports: [HealthModule],
      controllers: [...servedControllers(config.metricsEnabled)],
      providers: [
        { provide: SERVICE_CONFIGURATION, useValue: config },
        ...coreProviders(),
        ...meteringProviders(),
        ...serviceProviders(),
        ...jobProviders({ scheduler: options.scheduler ?? true }),
        ...invoicingProviders(),
        ...guardProviders(),
      ],
    };
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
