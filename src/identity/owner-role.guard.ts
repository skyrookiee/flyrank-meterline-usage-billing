import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ServiceError } from '../errors/service-error';
import { principalOf } from './principal';

   
                                                                     
  
                                                                                              
                                                                                             
                                                                                               
                                                                                             
  
                                                                                           
                                                                                           
                                                                      
   
@Injectable()
export class OwnerRoleGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const principal = principalOf(request);

    if (principal.role !== 'owner') {
      throw new ServiceError('FORBIDDEN', "The role may not read the operator's view.");
    }

    return true;
  }
}
