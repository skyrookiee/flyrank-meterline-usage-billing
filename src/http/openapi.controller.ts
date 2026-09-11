import { Controller, Get, Header, Inject } from '@nestjs/common';
import { SERVICE_CONFIGURATION } from '../config/configuration';
import type { ServiceConfiguration } from '../config/configuration';
import { openApiDocument } from './openapi';

   
                      
  
                                                                                    
                                                                                 
                                                                          
   
@Controller('openapi.json')
export class OpenApiController {
  constructor(
    @Inject(SERVICE_CONFIGURATION) private readonly configuration: ServiceConfiguration,
  ) {}

  @Get()
  @Header('Content-Type', 'application/json')
  document(): Record<string, unknown> {
    return openApiDocument(this.configuration.publicBaseUrl);
  }
}
