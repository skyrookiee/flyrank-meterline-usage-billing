import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { claimsOf } from './authentication.guard';
import type { MeAnswer } from './me';
import { MeService } from './me';

   
                               
  
                                                                                             
                                      
   
@Controller('v1/auth')
export class MeController {
  constructor(private readonly me: MeService) {}

  @Get('me')
  current(@Req() request: Request): Promise<MeAnswer> {
    return this.me.describe(claimsOf(request));
  }
}
