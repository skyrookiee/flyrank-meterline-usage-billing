import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';
import { principalOf } from './principal';

   
                                    
  
                                                                                           
                                                                                            
                                                                                
  
                                                                                            
                                                                                     
  
                                                                                         
                                             
   
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(private readonly reads: ReadLayer) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const principal = principalOf(request);

    if (!(await isPlatformAdmin(this.reads, principal.tenantId, principal.userId))) {
      throw new ServiceError('FORBIDDEN', 'The route is for a platform administrator.');
    }

    return true;
  }
}

   
                                                
  
                                                                                          
                                                                                     
                                     
   
export async function isPlatformAdmin(
  reads: Pick<ReadLayer, 'listScoped'>,
  tenantId: string,
  userId: string,
): Promise<boolean> {
  const rows = await reads.listScoped(
    tenantId,
    'users',
    [{ name: 'is_platform_admin', kind: 'boolean' }],
    { conditions: [{ column: 'id', value: userId }] },
    (values) => values.is_platform_admin,
  );

  return rows[0] === true;
}
