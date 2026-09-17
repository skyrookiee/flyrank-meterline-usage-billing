import { Controller, Get } from '@nestjs/common';
import { PlanCatalogue } from './plan-catalogue';
import { Described } from '../http/describe';
import type { PublishedCatalogue } from './plan-catalogue';

   
                                      
  
                                                                                     
                                                                                        
                                                                        
   
@Controller('v1/plans')
export class PlansController {
  constructor(private readonly catalogue: PlanCatalogue) {}

  @Described({
    summary: 'The published catalogue and the pinned prices',
    description:
      'The prices are the ones the cost engine prices with, so a customer can reproduce a bill by hand from this answer.',
    tags: ['catalogue'],
    security: false,
    responses: { '200': 'The catalogue.' },
  })
  @Get()
  async plans(): Promise<PublishedCatalogue> {
    return { plans: await this.catalogue.published() };
  }
}
