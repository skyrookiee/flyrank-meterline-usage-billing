import { Body, Controller, Post } from '@nestjs/common';
import type { RegistrationAnswer } from './registration';
import { Described } from '../http/describe';
import { RegistrationService } from './registration';

   
                          
  
                                                                                           
                                
   
@Controller('v1/auth')
export class RegistrationController {
  constructor(private readonly registration: RegistrationService) {}

  @Described({
    summary: 'Creates a tenant, an owner and a Free subscription',
    description:
      'The three records are written in one transaction, so a registration that fails leaves none of them behind.',
    tags: ['identity'],
    security: false,
    body: { required: true, description: 'The address, the password and the name of the tenant.' },
    responses: {
      '201': 'The session, the user, the tenant and the subscription.',
      '409': 'The address is taken.',
    },
  })
  @Post('register')
  register(@Body() body: unknown): Promise<RegistrationAnswer> {
    return this.registration.register(body);
  }
}
