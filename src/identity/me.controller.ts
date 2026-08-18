import { Body, Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { principalOf } from './principal';
import type { CurrentPrincipalBody } from './current-principal';
import { CurrentPrincipalQuery } from './current-principal';

   
                               
  
                                                                                             
                                                                                             
                                                                                       
   
@Controller('v1/auth')
export class MeController {
  constructor(private readonly principal: CurrentPrincipalQuery) {}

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
