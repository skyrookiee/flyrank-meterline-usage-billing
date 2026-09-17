import { Controller, Get, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Described } from '../http/describe';
import { ServiceError } from '../errors/service-error';
import { principalOf } from '../identity/principal';
import { pageSizeOf } from '../http/page-size';
import { AuditStore } from './audit-store';
import type { AuditRow } from './audit-store';

   
                   
  
                                                                                  
                                                                                      
                                                               
   
@Controller('v1/audit')
export class AuditController {
  constructor(private readonly audit: AuditStore) {}

                                            
  @Described({
    summary: 'What was done, and who did it',
    description:
      "The tenant's own audit trail: the key that was made, the key that was revoked, the month that was billed. An owner reads it and nobody else.",
    tags: ['operations'],
    security: true,
    responses: { '200': 'The records, newest first.', '403': 'Only an owner may read the audit.' },
  })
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
