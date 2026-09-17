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
import { Described } from '../http/describe';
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

  @Described({
    summary: 'Closes a discrepancy',
    description:
      'The reconciliation observes and names the differences it finds; this is how a person acts on one. The issue belongs to the calling tenant.',
    tags: ['operations'],
    security: true,
    parameters: [
      { name: 'id', in: 'path', required: true, description: 'The identifier of the issue.' },
    ],
    body: { required: true, description: 'Why the issue is closed.' },
    responses: {
      '200': 'The state of the issue.',
      '400': 'The reason is missing.',
      '404': 'There is no such issue.',
    },
  })
  @Described({
    summary: 'Closes a discrepancy',
    description:
      'The reconciliation observes and names the differences it finds; this is how a person acts on one. The issue belongs to the calling tenant.',
    tags: ['operations'],
    security: true,
    parameters: [
      { name: 'id', in: 'path', required: true, description: 'The identifier of the issue.' },
    ],
    body: { required: true, description: 'Why the issue is closed.' },
    responses: {
      '200': 'The state of the issue.',
      '400': 'The reason is missing.',
      '404': 'There is no such issue.',
    },
  })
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

     
                                                                          
    
                                                                                        
                                                                                      
                  
     
  @Described({
    summary: 'Adopts the provider view of the subscription',
    description:
      'An explicit repair: the provider is asked what it holds and the mirror is made to agree with it. It deliberately bypasses the rule that only a verified event may change the mirror, because a person looked at the two and decided. The caller must name the repair by a key, and an issue that is already closed is not repaired twice.',
    tags: ['operations'],
    security: true,
    parameters: [
      { name: 'id', in: 'path', required: true, description: 'The identifier of the issue.' },
    ],
    body: { required: true, description: 'Why the provider view is adopted.' },
    responses: {
      '200': 'The state of the issue.',
      '400': 'The reason is missing, or the idempotency key is.',
      '404': 'There is no such issue, or the provider does not know the subscription.',
    },
  })
  @Described({
    summary: 'Adopts the provider view of the subscription',
    description:
      'An explicit repair: the provider is asked what it holds and the mirror is made to agree with it. It deliberately bypasses the rule that only a verified event may change the mirror, because a person looked at the two and decided. The caller must name the repair by a key, and an issue that is already closed is not repaired twice.',
    tags: ['operations'],
    security: true,
    parameters: [
      { name: 'id', in: 'path', required: true, description: 'The identifier of the issue.' },
    ],
    body: { required: true, description: 'Why the provider view is adopted.' },
    responses: {
      '200': 'The state of the issue.',
      '400': 'The reason is missing, or the idempotency key is.',
      '404': 'There is no such issue, or the provider does not know the subscription.',
    },
  })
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
