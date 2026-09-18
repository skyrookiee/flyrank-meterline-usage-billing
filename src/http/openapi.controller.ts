import { Controller, Get, Inject } from '@nestjs/common';
import { SERVICE_CONFIGURATION } from '../config/configuration';
import type { ServiceConfiguration } from '../config/configuration';
import { servedControllers } from '../app-controllers';
import { ERROR_CATALOGUE } from '../errors/catalogue';
import { Described } from './describe';
import { contractDocument } from './openapi-builder';

   
                      
  
                                                                                    
                                                                                          
                                                                 
  
                                                                                         
   
@Controller('openapi.json')
export class OpenApiController {
  constructor(
    @Inject(SERVICE_CONFIGURATION) private readonly configuration: ServiceConfiguration,
  ) {}

  @Described({
    summary: 'The contract of the service',
    description:
      'The document that says what the service answers and how. It is built from the routes the service serves, so that it cannot be wrong about them.',
    tags: ['operations'],
    security: false,
    responses: { '200': 'The contract.' },
  })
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
