import { Body, Controller, Post } from '@nestjs/common';
import type { RegistrationAnswer } from './registration';
import { RegistrationService } from './registration';

   
                          
  
                                                                                           
                                
   
@Controller('v1/auth')
export class RegistrationController {
  constructor(private readonly registration: RegistrationService) {}

  @Post('register')
  register(@Body() body: unknown): Promise<RegistrationAnswer> {
    return this.registration.register(body);
  }
}
