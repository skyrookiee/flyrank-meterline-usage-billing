import { Controller, Get, Header, Inject } from '@nestjs/common';
import { SERVICE_CONFIGURATION } from '../config/configuration';
import { Described } from '../http/describe';
import type { ServiceConfiguration } from '../config/configuration';
import { openApiDocument } from './openapi';

   
                      
  
                                                                                    
                                                                                 
                                                                          
   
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
  @Header('Content-Type', 'application/json')
  document(): Record<string, unknown> {
    return openApiDocument(this.configuration.publicBaseUrl);
  }
}
