import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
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

                                                       
  @Post('tenants/:tenantId/suspend')
  async suspend(
    @Req() request: Request,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ): Promise<TenantAdminState> {
    return this.actions.suspend(tenantId, actorOf(request), reasonOf(body));
  }

                                                        
  @Post('tenants/:tenantId/resume')
  async resume(
    @Req() request: Request,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ): Promise<TenantAdminState> {
    return this.actions.resume(tenantId, actorOf(request), reasonOf(body));
  }

                                                                    
  @Post('tenants/:tenantId/plan-override')
  async overridePlan(
    @Req() request: Request,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ): Promise<TenantAdminState> {
    const planCode = planOf(body);
    return this.actions.overridePlan(tenantId, actorOf(request), planCode, reasonOf(body));
  }

                                                                           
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
