import { Controller, Get, Inject } from '@nestjs/common';
import { SERVICE_CONFIGURATION } from '../config/configuration';
import type { ServiceConfiguration } from '../config/configuration';
import { servedControllers } from '../app-controllers';
import { ERROR_CATALOGUE } from '../errors/catalogue';
import { contractDocument } from './openapi-builder';

   
                      
  
                                                                                    
                                                                                          
                                                                 
  
                                                                                         
   
@Controller('openapi.json')
export class OpenApiController {
  constructor(
    @Inject(SERVICE_CONFIGURATION) private readonly configuration: ServiceConfiguration,
  ) {}

  @Get()
  document(): Record<string, unknown> {
    return contractDocument({
      controllers: servedControllers(this.configuration.metricsEnabled),
      baseUrl: this.configuration.publicBaseUrl,
      errorCodes: ERROR_CATALOGUE,
      version: OPENAPI_VERSION,
    });
  }
}

const OPENAPI_VERSION = '3.0.3';
