import { MiddlewareConsumer, Module, RequestMethod } from '@nestjs/common';
import type { NestModule } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ErrorContractFilter } from './errors/error-contract.filter';
import { HealthModule } from './health/health.module';
import { RequestIdMiddleware } from './http/request-id.middleware';

   
                          
  
                                                                                         
                                                                                  
                                                                                
   
@Module({
  imports: [HealthModule],
  providers: [
    RequestIdMiddleware,
    ErrorContractFilter,
    { provide: APP_FILTER, useExisting: ErrorContractFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
