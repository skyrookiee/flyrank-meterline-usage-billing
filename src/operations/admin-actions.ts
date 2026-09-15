import type { DatabaseClient } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import type { ReadColumn } from '../database/row-mapper';
import type { PlanCatalogue } from '../costing/plan-catalogue';
import { renderUsd } from '../costing/cost-engine';
import { ServiceError } from '../errors/service-error';
import type { InvoiceStore } from '../invoicing/invoice-store';
import type { CreditNotes } from '../invoicing/credit-notes';
import type { AuditStore } from './audit-store';

   
                                                           
  
                                                                                          
                                                                                          
                                                                                            
  
                                                                                          
                                                                                  
             
   

export interface AdminActor {
                                      
  readonly userId: string;
                                        
  readonly tenantId: string;
  readonly requestId?: string | undefined;
}

                                                
export interface TenantAdminState {
  readonly tenantId: string;
  readonly status: 'active' | 'suspended';
  readonly planCode: string;
  readonly reason: string;
}

export interface CreditIssued {
  readonly number: string;
  readonly invoiceNumber: string;
                                              
  readonly amountNano: number;
  readonly amountUsd: string;
  readonly reason: string;
}

export class AdminActions {
  constructor(
    private readonly database: DatabaseClient,
    private readonly reads: ReadLayer,
    private readonly catalogue: PlanCatalogue,
    private readonly invoices: InvoiceStore,
    private readonly credits: CreditNotes,
    private readonly audit?: AuditStore,
  ) {}

     
                                                   
    
                                                                                           
                                                               
     
  async suspend(tenantId: string, actor: AdminActor, reason: string): Promise<TenantAdminState> {
    const before = await this.stateOf(tenantId);
    if (before.status === 'suspended') {
      return before;
    }

    await this.database.query(
      "UPDATE tenants SET status = 'suspended', updated_at = now() WHERE id = $1",
      [tenantId],
    );

    await this.audit?.record({
      tenantId,
      actorType: 'platform_admin',
      actorId: actor.userId,
      action: 'tenant.suspended',
      targetType: 'tenant',
      targetId: tenantId,
      before: { status: before.status },
      after: { status: 'suspended', reason },
      requestId: actor.requestId ?? null,
    });

    return { ...before, status: 'suspended', reason };
  }

     
                                                    
    
                                                                                        
                                                                           
     
  async resume(tenantId: string, actor: AdminActor, reason: string): Promise<TenantAdminState> {
    const before = await this.stateOf(tenantId);
    if (before.status === 'active') {
      return before;
    }

    await this.database.query(
      "UPDATE tenants SET status = 'active', updated_at = now() WHERE id = $1",
      [tenantId],
    );

    await this.audit?.record({
      tenantId,
      actorType: 'platform_admin',
      actorId: actor.userId,
      action: 'tenant.resumed',
      targetType: 'tenant',
      targetId: tenantId,
      before: { status: before.status },
      after: { status: 'active', reason },
      requestId: actor.requestId ?? null,
    });

    return { ...before, status: 'active', reason };
  }

     
                                        
    
                                                                                        
                                                                                      
                                                    
     
  async overridePlan(
    tenantId: string,
    actor: AdminActor,
    planCode: string,
    reason: string,
  ): Promise<TenantAdminState> {
    const before = await this.stateOf(tenantId);
    if (before.planCode === planCode) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [{ field: 'planCode', reason: 'The tenant is already on that plan.' }],
      });
    }

    const plans = await this.catalogue.all();
    if (!plans.some((plan) => plan.code === planCode)) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [{ field: 'planCode', reason: 'The plan is not one the service publishes.' }],
      });
    }

    const subscription = await this.subscriptionOf(tenantId);

    await this.database.transaction(async (tx) => {
      const held = await tx.query(
        `SELECT plan_code, current_period_start, current_period_end
           FROM subscriptions WHERE id = $1
           FOR UPDATE`,
        [subscription.id],
      );
      const row = held.rows[0];
      if (row === undefined) {
        throw new ServiceError('NOT_FOUND', 'The subscription was not found.');
      }

      await tx.query('UPDATE subscriptions SET plan_code = $2, updated_at = now() WHERE id = $1', [
        subscription.id,
        planCode,
      ]);

      await tx.query(
        `INSERT INTO plan_changes (
           tenant_id, plan_from, plan_to, effective_at, period_start, period_end
         )
         VALUES ($1, $2, $3, now(), $4, $5)`,
        [
          tenantId,
          String(row['plan_code']),
          planCode,
          row['current_period_start'],
          row['current_period_end'],
        ],
      );
    });

    await this.audit?.record({
      tenantId,
      actorType: 'platform_admin',
      actorId: actor.userId,
      action: 'tenant.plan_overridden',
      targetType: 'tenant',
      targetId: tenantId,
      before: { planCode: before.planCode },
      after: { planCode, reason },
      requestId: actor.requestId ?? null,
    });

    return { ...before, planCode, reason };
  }

     
                                         
    
                                                                                          
                                                                                    
                                     
    
                                                                                         
                                                           
     
  async credit(
    tenantId: string,
    actor: AdminActor,
    invoiceNumber: string,
    amountNano: number,
    reason: string,
  ): Promise<CreditIssued> {
    if (!Number.isSafeInteger(amountNano) || amountNano <= 0) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [{ field: 'amountNano', reason: 'The amount must be a whole number of nano-USD.' }],
      });
    }

    const invoice = await this.invoices.findByNumber(tenantId, invoiceNumber);
    if (invoice === undefined) {
      throw new ServiceError('NOT_FOUND', 'The invoice was not found.');
    }

    const alreadyCredited = await this.credits.totalFor(tenantId, invoice.id);
    if (alreadyCredited + amountNano > invoice.totalNano) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [
          {
            field: 'amountNano',
            reason: 'The amount is more than the invoice is worth.',
          },
        ],
      });
    }

    const note = await this.credits.issue(tenantId, {
      invoiceId: invoice.id,
      amountNano,
      reason,
      currency: invoice.currency,
    });

    await this.audit?.record({
      tenantId,
      actorType: 'platform_admin',
      actorId: actor.userId,
      action: 'invoice.credited',
      targetType: 'invoice',
      targetId: invoice.number,
      after: { creditNote: note.number, amountNano, reason },
      requestId: actor.requestId ?? null,
    });

    return {
      number: note.number,
      invoiceNumber: invoice.number,
      amountNano: note.amountNano,
      amountUsd: renderUsd(note.amountNano),
      reason: note.reason,
    };
  }

     
                                   
    
                                                                                       
                                                       
     
  private async subscriptionOf(tenantId: string): Promise<{ readonly id: string }> {
    const rows = await this.reads.list(
      tenantId,
      'subscriptions',
      [{ name: 'id', kind: 'uuid' }] as const satisfies readonly ReadColumn[],
      (values) => ({ id: values.id }),
    );

    const subscription = rows[0];
    if (subscription === undefined) {
      throw new ServiceError('NOT_FOUND', 'The subscription was not found.');
    }
    return subscription;
  }

     
                                     
    
                                                                                      
                                                              
     
  private async stateOf(tenantId: string): Promise<TenantAdminState> {
    const answer = await this.database.query(
      `SELECT t.status AS tenant_status, s.plan_code
         FROM tenants t
         LEFT JOIN subscriptions s ON s.tenant_id = t.id
        WHERE t.id = $1`,
      [tenantId],
    );

    const row = answer.rows[0];
    if (row === undefined) {
      throw new ServiceError('NOT_FOUND', 'The tenant was not found.');
    }

    return {
      tenantId,
      status: String(row['tenant_status']) === 'suspended' ? 'suspended' : 'active',
      planCode: planCodeOf(row['plan_code']),
      reason: '',
    };
  }
}

                                                             
function planCodeOf(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  return 'free';
}
