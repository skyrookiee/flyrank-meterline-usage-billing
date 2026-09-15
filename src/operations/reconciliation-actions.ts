import type { Clock } from '../clock';
import type { PlanCatalogue } from '../costing/plan-catalogue';
import type { DatabaseClient } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import { ServiceError } from '../errors/service-error';
import type { PaymentProviderPort } from '../payments/payment-port';
import type { AuditStore } from './audit-store';

   
                                                        
  
                                                                                          
                                                                                      
                                                                                        
             
  
                                                                                
                                                                                          
                                                                                        
                                                                                           
                                        
   

export interface ReconciliationActor {
                               
  readonly userId: string;
  readonly tenantId: string;
  readonly role: string;
  readonly requestId?: string | undefined;
}

export interface ReconciliationOutcome {
                                     
  readonly issueId: string;
  readonly status: 'resolved';
  readonly reason: string;
                                                 
  readonly adopted: boolean;
                                                                                   
  readonly planCode?: string;
}

const ISSUE_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'issue_type', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'expected_state', kind: 'json' },
  { name: 'actual_state', kind: 'json' },
] as const satisfies readonly ReadColumn[];

                                                          
const SUBSCRIPTION_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'plan_code', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'provider_customer_id', kind: 'optional_text' },
  { name: 'provider_subscription_id', kind: 'optional_text' },
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
  { name: 'cancel_at_period_end', kind: 'boolean' },
] as const satisfies readonly ReadColumn[];

interface Issue {
  readonly id: string;
  readonly issueType: string;
  readonly status: string;
  readonly expectedState: Record<string, unknown>;
  readonly actualState: Record<string, unknown>;
}

                                                             
interface Subscription {
  readonly id: string;
  readonly planCode: string;
  readonly status: string;
  readonly providerCustomerId: string | null;
  readonly providerSubscriptionId: string | null;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly cancelAtPeriodEnd: boolean;
}

export class ReconciliationActions {
  constructor(
    private readonly database: DatabaseClient,
    private readonly reads: ReadLayer,
    private readonly provider: PaymentProviderPort,
    private readonly catalogue: PlanCatalogue,
    private readonly clock: Clock,
    private readonly audit?: AuditStore,
  ) {}

     
                                    
    
                                                                                         
                                                           
     
  async acknowledge(
    tenantId: string,
    actor: ReconciliationActor,
    issueId: string,
    reason: string,
  ): Promise<ReconciliationOutcome> {
    const issue = await this.issueOf(tenantId, issueId);

    if (issue.status !== 'open') {
      return {
        issueId: issue.id,
        status: 'resolved',
        reason,
        adopted: false,
      };
    }

    await this.database.query(
      `UPDATE reconciliation_issues SET status = 'resolved', resolved_at = now() WHERE id = $1`,
      [issue.id],
    );

    await this.audit?.record({
      tenantId,
      actorType: actor.role === 'owner' ? 'owner' : 'platform_admin',
      actorId: actor.userId,
      action: 'reconciliation.acknowledged',
      targetType: 'reconciliation_issue',
      targetId: issue.id,
      before: { status: issue.status },
      after: { status: 'resolved', reason },
      requestId: actor.requestId ?? null,
    });

    return {
      issueId: issue.id,
      status: 'resolved',
      reason,
      adopted: false,
    };
  }

     
                                                                          
    
                                                                                      
                                                                                        
                                                                                        
                                          
    
                                                                                  
                                                                                    
                                                 
     
  async adoptProvider(
    tenantId: string,
    actor: ReconciliationActor,
    issueId: string,
    reason: string,
    idempotencyKey: string | undefined,
  ): Promise<ReconciliationOutcome> {
    if (idempotencyKey === undefined || idempotencyKey.trim() === '') {
      throw new ServiceError('MISSING_IDEMPOTENCY_KEY', 'The idempotency key is required.');
    }

    const issue = await this.issueOf(tenantId, issueId);
    if (issue.status !== 'open') {
      return {
        issueId: issue.id,
        status: 'resolved',
        reason,
        adopted: false,
      };
    }

    const subscription = await this.subscriptionOf(tenantId);
    if (subscription.providerSubscriptionId === null) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [
          {
            field: 'providerSubscriptionId',
            reason: 'The subscription has no provider identifier, so there is no view to adopt.',
          },
        ],
      });
    }

    const providerView = await this.provider.readSubscription(subscription.providerSubscriptionId);
    if (providerView === null) {
      throw new ServiceError('NOT_FOUND', 'The provider does not know that subscription.');
    }

    const plans = await this.catalogue.all();
    if (!plans.some((plan) => plan.code === providerView.planCode)) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [{ field: 'planCode', reason: 'The plan is not one the service publishes.' }],
      });
    }

    const next = {
      planCode: providerView.planCode,
      status: localStatusOf(providerView.status),
      periodStart: instantOf(providerView.periodStart) ?? subscription.periodStart,
      periodEnd: instantOf(providerView.periodEnd) ?? subscription.periodEnd,
      cancelAtPeriodEnd: providerView.cancelled,
    };

    await this.database.transaction(async (tx) => {
      await tx.query(
        `UPDATE subscriptions
            SET plan_code = $2,
                status = $3,
                current_period_start = $4,
                current_period_end = $5,
                cancel_at_period_end = $6,
                updated_at = now()
          WHERE tenant_id = $1`,
        [
          tenantId,
          next.planCode,
          next.status,
          next.periodStart,
          next.periodEnd,
          next.cancelAtPeriodEnd,
        ],
      );

      if (next.planCode !== subscription.planCode) {
        await tx.query(
          `INSERT INTO plan_changes (
             tenant_id, plan_from, plan_to, effective_at, period_start, period_end
           )
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            tenantId,
            subscription.planCode,
            next.planCode,
            this.clock.now(),
            next.periodStart,
            next.periodEnd,
          ],
        );
      }

      await tx.query(
        `UPDATE reconciliation_issues SET status = 'resolved', resolved_at = now() WHERE id = $1`,
        [issue.id],
      );
    });

    await this.audit?.record({
      tenantId,
      actorType: actor.role === 'owner' ? 'owner' : 'platform_admin',
      actorId: actor.userId,
      action: 'reconciliation.provider_adopted',
      targetType: 'reconciliation_issue',
      targetId: issue.id,
      before: {
        planCode: subscription.planCode,
        status: subscription.status,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      },
      after: {
        planCode: next.planCode,
        status: next.status,
        cancelAtPeriodEnd: next.cancelAtPeriodEnd,
        reason,
        idempotencyKey,
      },
      requestId: actor.requestId ?? null,
    });

    return {
      issueId: issue.id,
      status: 'resolved',
      reason,
      adopted: true,
      planCode: next.planCode,
    };
  }

                                                                              
  private async issueOf(tenantId: string, issueId: string): Promise<Issue> {
    const found = await this.reads.listScoped(
      tenantId,
      'reconciliation_issues',
      ISSUE_COLUMNS,
      { conditions: [{ column: 'id', value: issueId }] },
      toIssue,
    );

    const issue = found[0];
    if (issue === undefined) {
      throw new ServiceError('NOT_FOUND', 'The issue was not found.');
    }
    return issue;
  }

                                       
  private async subscriptionOf(tenantId: string): Promise<Subscription> {
    const found = await this.reads.list(
      tenantId,
      'subscriptions',
      SUBSCRIPTION_COLUMNS,
      toSubscription,
    );

    const subscription = found[0];
    if (subscription === undefined) {
      throw new ServiceError('NOT_FOUND', 'The subscription was not found.');
    }
    return subscription;
  }
}

function toIssue(values: ReadValues<typeof ISSUE_COLUMNS>): Issue {
  return {
    id: values.id,
    issueType: values.issue_type,
    status: values.status,
    expectedState: values.expected_state,
    actualState: values.actual_state,
  };
}

function toSubscription(values: ReadValues<typeof SUBSCRIPTION_COLUMNS>): Subscription {
  return {
    id: values.id,
    planCode: values.plan_code,
    status: values.status,
    providerCustomerId: values.provider_customer_id,
    providerSubscriptionId: values.provider_subscription_id,
    periodStart: values.current_period_start,
    periodEnd: values.current_period_end,
    cancelAtPeriodEnd: values.cancel_at_period_end,
  };
}

   
                                                    
  
                                                                                   
                                                                           
   
function localStatusOf(status: string): 'active' | 'past_due' | 'canceled' {
  const normalised = status.trim().toLowerCase();
  if (normalised === 'active') {
    return 'active';
  }
  if (normalised === 'canceled' || normalised === 'cancelled') {
    return 'canceled';
  }
  return 'past_due';
}

                                                           
function instantOf(value: string | null): Date | null {
  if (value === null) {
    return null;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : new Date(parsed);
}
