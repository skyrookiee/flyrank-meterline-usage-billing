import { Controller, Get, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ServiceError } from '../errors/service-error';
import { principalOf } from '../identity/principal';
import { pageSizeOf } from '../http/page-size';
import { AuditStore } from './audit-store';
import type { AuditRow } from './audit-store';

   
                   
  
                                                                                  
                                                                                      
                                                               
   
@Controller('v1/audit')
export class AuditController {
  constructor(private readonly audit: AuditStore) {}

                                            
  @Get()
  async list(
    @Req() request: Request,
    @Query() query: Record<string, unknown>,
  ): Promise<{ readonly items: readonly AuditRow[] }> {
    const principal = principalOf(request);
    if (principal.role !== 'owner') {
      throw new ServiceError('FORBIDDEN', 'Only an owner may read the audit.');
    }

    return { items: await this.audit.list(principal.tenantId, pageSizeOf(query['limit'])) };
  }
}
