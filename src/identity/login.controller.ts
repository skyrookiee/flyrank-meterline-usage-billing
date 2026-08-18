import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import type { LoginAnswer } from './login';
import { LoginService } from './login';

   
                   
  
                                                                                              
                                        
   
@Controller('v1/auth')
export class LoginController {
  constructor(private readonly logins: LoginService) {}

  @Post('login')
  @HttpCode(200)
  login(@Body() body: unknown): Promise<LoginAnswer> {
    return this.logins.login(body);
  }
}
