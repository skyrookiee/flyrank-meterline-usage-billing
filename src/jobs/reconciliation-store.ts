import type { DatabaseClient } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import type { ReadColumn } from '../database/row-mapper';
import type { LocalSubscription, MismatchType, ReconciliationDrift } from './reconciliation';

   
                            
  
                                                                                                 
                                                                                               
                                                                                               
                                                                                              
                                                                                                  
                                                                             
   

                                                               
export interface MirrorSubscription extends LocalSubscription {
                                                            
  readonly tenantSlug: string;
}

                                                                         
const ALERT_TYPE = 'reconciliation_mismatch';

                                  
const ALERT_SEVERITY = 'warning';

                                                                          
const PHRASES: Record<MismatchType, string> = {
  plan_mismatch: 'the plan',
  status_mismatch: 'the status',
  period_mismatch: 'the period',
  cancellation_mismatch: 'the cancellation flag',
};

   
                                       
  
                                                                                               
                                                                                                
                                                  
   
const MIRROR_STATEMENT = `
  SELECT s.tenant_id, t.slug AS tenant_slug, s.provider_customer_id, s.provider_subscription_id,
         s.plan_code, s.status, s.current_period_start, s.current_period_end, s.cancel_at_period_end
  FROM subscriptions s
  JOIN tenants t ON t.id = s.tenant_id
  ORDER BY s.tenant_id
`;

                                           
const ISSUE_STATEMENT = `
  INSERT INTO reconciliation_issues (tenant_id, issue_type, expected_state, actual_state, status, resolved_at)
  VALUES ($1, $2, $3, $4, 'open', NULL)
`;

                                           
const ALERT_STATEMENT = `
  INSERT INTO alerts (tenant_id, alert_type, severity, message)
  VALUES ($1, $2, $3, $4)
`;

                                                                                                      
const SYSTEM_ALERT_STATEMENT = `
  INSERT INTO alerts (tenant_id, alert_type, severity, message)
  VALUES (NULL, $1, $2, $3)
`;

const OPEN_ISSUE_COLUMNS = [{ name: 'id', kind: 'uuid' }] as const satisfies readonly ReadColumn[];

export class ReconciliationStore {
  constructor(
    private readonly database: DatabaseClient,
    private readonly reads: ReadLayer,
  ) {}

     
                                         
    
                                                                                               
                                                                                                  
                                         
     
  async mirror(): Promise<MirrorSubscription[]> {
    const answer = await this.database.query(MIRROR_STATEMENT);

    return answer.rows.map((row) => ({
      tenantId: String(row['tenant_id']),
      tenantSlug: String(row['tenant_slug']),
      providerCustomerId: optionalText(row['provider_customer_id']),
      providerSubscriptionId: optionalText(row['provider_subscription_id']),
      planCode: String(row['plan_code']),
      status: String(row['status']),
      periodStart: toDate(row['current_period_start']),
      periodEnd: toDate(row['current_period_end']),
      cancelAtPeriodEnd: row['cancel_at_period_end'] === true,
    }));
  }

     
                                                  
    
                                                                                                   
                              
     
  async hasOpenIssue(tenantId: string): Promise<boolean> {
    const issues = await this.reads.listScoped(
      tenantId,
      'reconciliation_issues',
      OPEN_ISSUE_COLUMNS,
      { conditions: [{ column: 'status', value: 'open' }] },
      (values) => values.id,
    );

    return issues.length > 0;
  }

     
                                                  
    
                                                                                           
                                                                                                 
                                                                                                 
        
     
  async recordDrift(
    subscription: MirrorSubscription,
    drift: ReconciliationDrift,
  ): Promise<boolean> {
    if (await this.hasOpenIssue(subscription.tenantId)) {
      return false;
    }

    await this.database.transaction(async (tx) => {
      await tx.query(ISSUE_STATEMENT, [
        subscription.tenantId,
        drift.type,
        drift.expected,
        drift.actual,
      ]);
      await tx.query(ALERT_STATEMENT, [
        subscription.tenantId,
        ALERT_TYPE,
        ALERT_SEVERITY,
        `The provider's view of the subscription for tenant '${subscription.tenantSlug}' ` +
          `differs from the local mirror: ${PHRASES[drift.type]}.`,
      ]);
    });

    return true;
  }

     
                                                                                           
    
                                                                                             
                                                                 
     
  async recordUnresolved(providerSubscriptionId: string): Promise<void> {
    await this.database.query(SYSTEM_ALERT_STATEMENT, [
      ALERT_TYPE,
      ALERT_SEVERITY,
      `The provider's subscription '${providerSubscriptionId}' resolves to no local subscription.`,
    ]);
  }
}

function toDate(value: unknown): Date {
  return value instanceof Date ? value : new Date(String(value));
}

                                                                      
function optionalText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}
