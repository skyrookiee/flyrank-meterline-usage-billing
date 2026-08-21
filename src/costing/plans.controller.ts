import { Controller, Get } from '@nestjs/common';
import { PlanCatalogue } from './plan-catalogue';
import type { PublishedCatalogue } from './plan-catalogue';

   
                                      
  
                                                                                     
                                                                                        
                                                                        
   
@Controller('v1/plans')
export class PlansController {
  constructor(private readonly catalogue: PlanCatalogue) {}

  @Get()
  async plans(): Promise<PublishedCatalogue> {
    return { plans: await this.catalogue.published() };
  }
}
