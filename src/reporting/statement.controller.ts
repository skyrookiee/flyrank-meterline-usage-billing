import { Controller, Get, Inject, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CLOCK } from '../clock';
import type { Clock } from '../clock';
import { principalOf } from '../identity/principal';
import type { StatementBody } from './statement';
import { Statement } from './statement';

   
                       
  
                                                                                           
                                                                  
  
                                                                                              
                                                                            
   
@Controller('v1/statements')
export class StatementController {
  constructor(
    private readonly statement: Statement,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async current(
    @Req() request: Request,
  ): Promise<StatementBody & { readonly generatedAt: string }> {
    const body = await this.statement.forTenant(principalOf(request).tenantId);
    return { ...body, generatedAt: this.clock.now().toISOString() };
  }
}
