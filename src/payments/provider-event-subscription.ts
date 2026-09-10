   
                                                     
  
                                                                                        
                                                                                        
                                                                  
   

import type { Clock } from '../clock';
import type { ProviderEvent } from './provider-event-receipt';
import type { ServiceConfiguration } from '../config/configuration';
import { PAID_PLAN_CODE } from '../costing/plan-catalogue';
import type { Transaction } from '../database/database-client';
import { mapRow } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import type { CustomerMatch, Subject } from './provider-event-subject';
import type { SubscriptionRow } from './provider-event-row';
import {
  PLAN_CODE_COLUMNS,
  SUBSCRIPTION_COLUMNS,
  SUBSCRIPTION_NAMES,
  toSubscription,
} from './provider-event-row';

   
                                                     
   
export class SubscriptionStore {
  constructor(
    private readonly configuration: ServiceConfiguration,
    private readonly clock: Clock,
    private readonly reads: ReadLayer,
  ) {}
     
                                                                                   
    
                                                                                               
                                                                                             
                                                                                               
                        
     
  async resolvePlan(subject: Subject): Promise<string | null> {
    if (subject.priceId !== null) {
      return subject.priceId === this.configuration.stripePlanPriceIdPro ? PAID_PLAN_CODE : null;
    }

    if (subject.planCode !== null) {
      return (await this.planExists(subject.planCode)) ? subject.planCode : null;
    }

    return null;
  }

  async planExists(planCode: string): Promise<boolean> {
    const codes = await this.reads.catalogue(PLAN_CODE_COLUMNS, (values) => values.code);
    return codes.includes(planCode);
  }

     
                                            
    
                                                                                                
                                                                                                 
                                                                                    
    
                                                                                              
                                                                                                 
                                                           
     
  async findRow(transaction: Transaction, subject: Subject): Promise<SubscriptionRow | undefined> {
    if (subject.providerSubscriptionId !== null) {
      const row = await this.rowByProviderSubscription(transaction, subject.providerSubscriptionId);
      if (row !== undefined) {
        return row;
      }
    }

    if (subject.providerCustomerId !== null) {
      const match = await this.rowByProviderCustomer(transaction, subject.providerCustomerId);
      if (match.kind === 'one') {
        return match.row;
      }

                                                                                                  
                                                                                                   
                                                                                                   
                                   
      if (match.kind === 'ambiguous') {
        return undefined;
      }
    }

    if (subject.sessionTenantId !== null) {
      const rows = await this.reads.list(
        subject.sessionTenantId,
        'subscriptions',
        SUBSCRIPTION_COLUMNS,
        toSubscription,
      );
      return rows[0];
    }

    return undefined;
  }

                                                                  
  async rowByProviderSubscription(
    transaction: Transaction,
    providerSubscriptionId: string,
  ): Promise<SubscriptionRow | undefined> {
    const answer = await transaction.query(
      `SELECT ${SUBSCRIPTION_NAMES} FROM subscriptions
        WHERE provider_subscription_id = $1
        LIMIT 1`,
      [providerSubscriptionId],
    );

    const row = answer.rows[0];
    return row === undefined ? undefined : mapRow(row, SUBSCRIPTION_COLUMNS, toSubscription);
  }

                                                              
  async rowByProviderCustomer(
    transaction: Transaction,
    providerCustomerId: string,
  ): Promise<CustomerMatch> {
    const answer = await transaction.query(
      `SELECT ${SUBSCRIPTION_NAMES} FROM subscriptions
        WHERE provider_customer_id = $1
        ORDER BY id`,
      [providerCustomerId],
    );

                                                                                                 
                                                                                               
                                                          
    if (answer.rows.length > 1) {
      return { kind: 'ambiguous' };
    }

    const row = answer.rows[0];
    return row === undefined
      ? { kind: 'none' }
      : { kind: 'one', row: mapRow(row, SUBSCRIPTION_COLUMNS, toSubscription) };
  }

     
                                            
    
                                                                                            
                                                                                         
                                                                                             
                                                                                          
     
  async recordPlanChange(
    transaction: Transaction,
    row: SubscriptionRow,
    next: SubscriptionRow,
  ): Promise<void> {
                                                                                        
                                                                                          
                                                 
    const effectiveAt =
      next.periodStart.getTime() === row.periodStart.getTime()
        ? this.clock.now()
        : next.periodStart;

    await transaction.query(
      `INSERT INTO plan_changes (tenant_id, plan_from, plan_to, effective_at, period_start, period_end)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [row.tenantId, row.planCode, next.planCode, effectiveAt, next.periodStart, next.periodEnd],
    );
  }

  async write(
    transaction: Transaction,
    subscriptionId: string,
    next: SubscriptionRow,
    event?: ProviderEvent,
  ): Promise<void> {
    await transaction.query(
      `UPDATE subscriptions
          SET plan_code = $2,
              status = $3,
              provider_customer_id = $4,
              provider_subscription_id = $5,
              current_period_start = $6,
              current_period_end = $7,
              cancel_at_period_end = $8,
              last_provider_event_at = COALESCE($9, last_provider_event_at),
              last_provider_event_id = COALESCE($10, last_provider_event_id),
              updated_at = $11
        WHERE id = $1`,
      [
        subscriptionId,
        next.planCode,
        next.status,
        next.providerCustomerId,
        next.providerSubscriptionId,
        next.periodStart,
        next.periodEnd,
        next.cancelAtPeriodEnd,
        event?.createdAt ?? null,
        event?.id ?? null,
        this.clock.now(),
      ],
    );
  }
}
