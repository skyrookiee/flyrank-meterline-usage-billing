import { Body, Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Described } from '../http/describe';
import { principalOf } from './principal';
import type { CurrentPrincipalBody } from './current-principal';
import { CurrentPrincipalQuery } from './current-principal';

   
                               
  
                                                                                             
                                                                                             
                                                                                       
   
@Controller('v1/auth')
export class MeController {
  constructor(private readonly principal: CurrentPrincipalQuery) {}

  @Described({
    summary: 'The caller, their tenant and their subscription',
    description: 'The tenant comes from the token, never from a parameter.',
    tags: ['identity'],
    security: true,
    responses: { '200': 'The caller and their tenant.', '401': 'There is no usable credential.' },
  })
  @Get('me')
  async current(@Req() request: Request, @Body() body: unknown): Promise<CurrentPrincipalBody> {
    const answer = await this.principal.read(principalOf(request), body);

    return {
      user: answer.user,
      tenant: answer.tenant,
      subscription: answer.subscription,
    };
  }
}
