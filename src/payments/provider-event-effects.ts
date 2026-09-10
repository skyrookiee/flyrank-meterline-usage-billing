   
                                                                
  
                                                                                        
                                                                                         
                                                     
   

import type { Clock } from '../clock';
import { BASE_PLAN_CODE } from '../costing/plan-catalogue';
import type { Transaction } from '../database/database-client';
import { oneMonthLater } from '../period';
import type { ProviderEvent } from './provider-event-receipt';
import type { ProviderEventOutcome } from './provider-event-receipt';
import type { SubscriptionStore } from './provider-event-subscription';
import type { Subject } from './provider-event-subject';
import type { SubscriptionRow } from './provider-event-row';
import {
  CHECKOUT_COMPLETED,
  LEGACY_SUBSCRIPTION_DELETED,
  LEGACY_SUBSCRIPTION_UPDATED,
  SUBSCRIPTION_DELETED,
  SUBSCRIPTION_UPDATED,
  readSubject,
  periodOf,
  periodHeld,
  namesPlan,
  changed,
} from './provider-event-subject';

export interface ProviderEventEffect {
     
                                                                         
    
                                                                                             
                                                                                          
              
     
  apply(transaction: Transaction, event: ProviderEvent): Promise<ProviderEventOutcome>;
}

export class ProviderEventEffects implements ProviderEventEffect {
  constructor(
    private readonly clock: Clock,
    private readonly store: SubscriptionStore,
  ) {}

     
                                                                    
    
                                                                                               
                                                                                             
                                                                                                
                                                       
     
  async apply(transaction: Transaction, event: ProviderEvent): Promise<ProviderEventOutcome> {
    const subject = readSubject(event);
    const row = await this.store.findRow(transaction, subject);
    if (row === undefined) {
      return 'ignored';
    }

                                                                                     
                                                                                           
                                                                 
    if (this.isStale(row, event)) {
      return 'stale';
    }

    const next = await this.nextRow(event.type, row, subject);
    if (next === null) {
      return 'ignored';
    }

    if (!changed(row, next)) {
      return 'ignored';
    }

    await this.store.write(transaction, row.id, next, event);
    if (next.planCode !== row.planCode) {
      await this.store.recordPlanChange(transaction, row, next);
    }
    return 'applied';
  }

     
                                                                                
    
                                                                                    
                                                                                          
                                                                                      
                                              
     
  private isStale(row: SubscriptionRow, event: ProviderEvent): boolean {
    if (event.createdAt === null || row.lastProviderEventAt === null) {
      return false;
    }
    return event.createdAt.getTime() < row.lastProviderEventAt.getTime();
  }

     
                                                                                       
    
                                                                               
     
  private async nextRow(
    type: string,
    row: SubscriptionRow,
    subject: Subject,
  ): Promise<SubscriptionRow | null> {
    switch (type) {
      case CHECKOUT_COMPLETED:
        return this.checkoutCompletion(row, subject);
      case SUBSCRIPTION_UPDATED:
      case LEGACY_SUBSCRIPTION_UPDATED:
        return this.subscriptionUpdate(row, subject);
      case SUBSCRIPTION_DELETED:
      case LEGACY_SUBSCRIPTION_DELETED:
        return this.deletion(row);
      default:
        return null;
    }
  }

     
                                                                        
    
                                                                                               
                                                                                              
                                                                              
     
  private async checkoutCompletion(
    row: SubscriptionRow,
    subject: Subject,
  ): Promise<SubscriptionRow | null> {
    const planCode = await this.store.resolvePlan(subject);
    if (planCode === null) {
      return null;
    }

    const period = periodOf(subject);
    if (period.kind === 'invalid') {
      return null;
    }

    const completedAt = this.clock.now();
    const held = periodHeld(row, period, {
      start: completedAt,
      end: oneMonthLater(completedAt),
    });
    return {
      ...row,
      planCode,
      status: 'active',
      providerCustomerId: subject.providerCustomerId ?? row.providerCustomerId,
      providerSubscriptionId: subject.providerSubscriptionId ?? row.providerSubscriptionId,
      periodStart: held.start,
      periodEnd: held.end,
    };
  }

     
                                        
    
                                                                                               
                                                                                               
                                                  
     
  private async subscriptionUpdate(
    row: SubscriptionRow,
    subject: Subject,
  ): Promise<SubscriptionRow | null> {
    const period = periodOf(subject);
    if (period.kind === 'invalid') {
      return null;
    }

    const planCode = namesPlan(subject) ? await this.store.resolvePlan(subject) : row.planCode;
    if (planCode === null) {
      return null;
    }

    const held = periodHeld(row, period, { start: row.periodStart, end: row.periodEnd });
    return {
      ...row,
      planCode,
      status: subject.status ?? row.status,
      providerCustomerId: subject.providerCustomerId ?? row.providerCustomerId,
      cancelAtPeriodEnd: subject.cancelAtPeriodEnd ?? row.cancelAtPeriodEnd,
      periodStart: held.start,
      periodEnd: held.end,
    };
  }

     
                                                                       
    
                                                                                            
                                                                                            
                                          
     
  private deletion(row: SubscriptionRow): SubscriptionRow {
    return { ...row, planCode: BASE_PLAN_CODE, status: 'canceled' };
  }
}
