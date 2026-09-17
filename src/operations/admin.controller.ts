import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Described } from '../http/describe';
import { ServiceError } from '../errors/service-error';
import { currentRequestContext } from '../http/request-context';
import { principalOf } from '../identity/principal';
import { PlatformAdminGuard } from '../identity/platform-admin.guard';
import { AdminActions } from './admin-actions';
import type { AdminActor, CreditIssued, TenantAdminState } from './admin-actions';

   
                                      
  
                                                                                          
                                                                                         
                                                                                           
                                                          
  
                                                                                          
                                                                            
   
@Controller('v1/admin')
@UseGuards(PlatformAdminGuard)
export class AdminController {
  constructor(private readonly actions: AdminActions) {}

                                                       
  @Described({
    summary: 'Suspends a tenant',
    description:
      'A suspended tenant is not served, whatever its subscription says. The reason is required and is recorded in the audit.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
    ],
    body: { required: true, description: 'Why the tenant is suspended.' },
    responses: {
      '201': 'The state of the tenant.',
      '400': 'The reason is missing.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such tenant.',
    },
  })
  @Described({
    summary: 'Suspends a tenant',
    description:
      'A suspended tenant is not served, whatever its subscription says. The reason is required and is recorded in the audit.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
    ],
    body: { required: true, description: 'Why the tenant is suspended.' },
    responses: {
      '201': 'The state of the tenant.',
      '400': 'The reason is missing.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such tenant.',
    },
  })
  @Post('tenants/:tenantId/suspend')
  async suspend(
    @Req() request: Request,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ): Promise<TenantAdminState> {
    return this.actions.suspend(tenantId, actorOf(request), reasonOf(body));
  }

                                                        
  @Described({
    summary: 'Resumes a tenant',
    description:
      'The subscription is not touched: a tenant whose subscription is not active is still refused, because that is the provider answer and not the platform one.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
    ],
    body: { required: true, description: 'Why the tenant is resumed.' },
    responses: {
      '201': 'The state of the tenant.',
      '400': 'The reason is missing.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such tenant.',
    },
  })
  @Described({
    summary: 'Resumes a tenant',
    description:
      'The subscription is not touched: a tenant whose subscription is not active is still refused, because that is the provider answer and not the platform one.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
    ],
    body: { required: true, description: 'Why the tenant is resumed.' },
    responses: {
      '201': 'The state of the tenant.',
      '400': 'The reason is missing.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such tenant.',
    },
  })
  @Post('tenants/:tenantId/resume')
  async resume(
    @Req() request: Request,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ): Promise<TenantAdminState> {
    return this.actions.resume(tenantId, actorOf(request), reasonOf(body));
  }

                                                                    
  @Described({
    summary: 'Moves a tenant onto another plan',
    description:
      'The change is recorded as a plan change of the current period, so the period allowance is measured against the old plan before the change and the new plan after it.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
    ],
    body: { required: true, description: 'The plan to move the tenant onto, and why.' },
    responses: {
      '201': 'The state of the tenant.',
      '400': 'The plan is missing or is not one the service publishes.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such tenant.',
    },
  })
  @Described({
    summary: 'Moves a tenant onto another plan',
    description:
      'The change is recorded as a plan change of the current period, so the period allowance is measured against the old plan before the change and the new plan after it.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
    ],
    body: { required: true, description: 'The plan to move the tenant onto, and why.' },
    responses: {
      '201': 'The state of the tenant.',
      '400': 'The plan is missing or is not one the service publishes.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such tenant.',
    },
  })
  @Post('tenants/:tenantId/plan-override')
  async overridePlan(
    @Req() request: Request,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ): Promise<TenantAdminState> {
    const planCode = planOf(body);
    return this.actions.overridePlan(tenantId, actorOf(request), planCode, reasonOf(body));
  }

                                                                           
  @Described({
    summary: 'Gives money back against an invoice',
    description:
      'The invoice is not changed: it was issued, and what was issued stays what was issued. The note is a document of its own, and the invoice carries what has been credited and what is still owed.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
      { name: 'number', in: 'path', required: true, description: 'The number of the invoice.' },
    ],
    body: { required: true, description: 'How much is given back, and why.' },
    responses: {
      '201': 'The credit note.',
      '400': 'The amount is missing, or is more than the invoice is worth.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such invoice.',
    },
  })
  @Described({
    summary: 'Gives money back against an invoice',
    description:
      'The invoice is not changed: it was issued, and what was issued stays what was issued. The note is a document of its own, and the invoice carries what has been credited and what is still owed.',
    tags: ['operations'],
    security: true,
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        description: 'The identifier of the tenant.',
      },
      { name: 'number', in: 'path', required: true, description: 'The number of the invoice.' },
    ],
    body: { required: true, description: 'How much is given back, and why.' },
    responses: {
      '201': 'The credit note.',
      '400': 'The amount is missing, or is more than the invoice is worth.',
      '403': 'The caller is not a platform administrator.',
      '404': 'There is no such invoice.',
    },
  })
  @Post('tenants/:tenantId/invoices/:number/credit')
  async credit(
    @Req() request: Request,
    @Param('tenantId') tenantId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<CreditIssued> {
    return this.actions.credit(tenantId, actorOf(request), number, amountOf(body), reasonOf(body));
  }
}

function actorOf(request: Request): AdminActor {
  const principal = principalOf(request);
  return {
    userId: principal.userId,
    tenantId: principal.tenantId,
    requestId: currentRequestContext()?.requestId,
  };
}

function reasonOf(body: unknown): string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'reason', reason: 'The reason for the action is required.' }],
    });
  }
  const reason = (body as { readonly reason?: unknown })['reason'];
  if (typeof reason !== 'string' || reason.trim() === '') {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'reason', reason: 'The reason for the action is required.' }],
    });
  }
  if (reason.trim().length > 500) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'reason', reason: 'The reason for the action is too long.' }],
    });
  }
  return reason.trim();
}

                                                                    
function amountOf(body: unknown): number {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'amountNano', reason: 'The amount is required.' }],
    });
  }
  const amount = (body as { readonly amountNano?: unknown })['amountNano'];
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount)) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'amountNano', reason: 'The amount must be a whole number of nano-USD.' }],
    });
  }
  return amount;
}

function planOf(body: unknown): string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'planCode', reason: 'The plan is required.' }],
    });
  }
  const planCode = (body as { readonly planCode?: unknown })['planCode'];
  if (typeof planCode !== 'string' || planCode.trim() === '') {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'planCode', reason: 'The plan is required.' }],
    });
  }
  return planCode.trim();
}
