import { Controller, Get, Header } from '@nestjs/common';
import { Metrics } from './metrics';
import { Described } from '../http/describe';

   
                     
  
                                                                                       
                                                                                         
                                                     
   
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metrics: Metrics) {}

  @Described({
    summary: 'The metrics of the service',
    description:
      'The counters, the gauges and the durations in the format a scraper reads. It needs a credential like every other route, because the metrics of a billing service name its tenants and its money.',
    tags: ['operations'],
    security: true,
    responses: { '200': 'The exposition.' },
  })
  @Get()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  read(): string {
    return this.metrics.render();
  }
}
