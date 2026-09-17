import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import type { LoginAnswer } from './login';
import { Described } from '../http/describe';
import { LoginService } from './login';

   
                   
  
                                                                                              
                                        
   
@Controller('v1/auth')
export class LoginController {
  constructor(private readonly logins: LoginService) {}

  @Described({
    summary: 'Exchanges a password for a token',
    description: 'A refused password and an unknown address answer the same way.',
    tags: ['identity'],
    security: false,
    body: { required: true, description: 'The address and the password.' },
    responses: { '200': 'The session.', '401': 'The password was not accepted.' },
  })
  @Post('login')
  @HttpCode(200)
  login(@Body() body: unknown): Promise<LoginAnswer> {
    return this.logins.login(body);
  }
}
