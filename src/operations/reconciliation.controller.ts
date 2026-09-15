import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ServiceError } from '../errors/service-error';
import { currentRequestContext } from '../http/request-context';
import { OwnerRoleGuard } from '../identity/owner-role.guard';
import { principalOf } from '../identity/principal';
import { ReconciliationActions } from './reconciliation-actions';
import type { ReconciliationActor, ReconciliationOutcome } from './reconciliation-actions';

   
                               
  
                                                                                         
                                                                                        
                                                                      
  
                                                                                       
                                                                 
   
@Controller('v1/reconciliation')
@UseGuards(OwnerRoleGuard)
export class ReconciliationController {
  constructor(private readonly actions: ReconciliationActions) {}

  @Post(':id/acknowledge')
  @HttpCode(HttpStatus.OK)
  async acknowledge(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<ReconciliationOutcome> {
    return this.actions.acknowledge(
      principalOf(request).tenantId,
      actorOf(request),
      id,
      reasonOf(body),
    );
  }

     
                                                                          
    
                                                                                        
                                                                                      
                  
     
  @Post(':id/adopt-provider')
  @HttpCode(HttpStatus.OK)
  async adoptProvider(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<ReconciliationOutcome> {
    return this.actions.adoptProvider(
      principalOf(request).tenantId,
      actorOf(request),
      id,
      reasonOf(body),
      currentRequestContext()?.idempotencyKey,
    );
  }
}

function actorOf(request: Request): ReconciliationActor {
  const principal = principalOf(request);
  return {
    userId: principal.userId,
    tenantId: principal.tenantId,
    role: principal.role,
    requestId: currentRequestContext()?.requestId,
  };
}

function reasonOf(body: unknown): string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'reason', reason: 'The reason for the repair is required.' }],
    });
  }
  const reason = (body as { readonly reason?: unknown })['reason'];
  if (typeof reason !== 'string' || reason.trim() === '') {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'reason', reason: 'The reason for the repair is required.' }],
    });
  }
  if (reason.trim().length > 500) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'reason', reason: 'The reason for the repair is too long.' }],
    });
  }
  return reason.trim();
}
