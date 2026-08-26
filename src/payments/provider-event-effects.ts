import type { Clock } from '../clock';
import type { ServiceConfiguration } from '../config/configuration';
import { BASE_PLAN_CODE, PAID_PLAN_CODE } from '../costing/plan-catalogue';
import type { Transaction } from '../database/database-client';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import { mapRow } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import { oneMonthLater } from '../period';
import type { ProviderEvent, ProviderEventOutcome } from './provider-event-receipt';

   
                              
  
                                                                                               
                                                                                             
                                                                                               
  
                                                                                                 
                                                                                              
                                                                                                 
                                                                                                 
                                            
  
                                                                                                 
                                                                                                
              
   

export interface ProviderEventEffect {
     
                                                                         
    
                                                                                             
                                                                                          
              
     
  apply(transaction: Transaction, event: ProviderEvent): Promise<ProviderEventOutcome>;
}

                                             
const CHECKOUT_COMPLETED = 'checkout.session.completed';

                                                    
const SUBSCRIPTION_UPDATED = 'subscription.updated';

                                                    
const SUBSCRIPTION_DELETED = 'subscription.deleted';

                                                       
const STATUSES = ['active', 'past_due', 'canceled'] as const;

const SUBSCRIPTION_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'plan_code', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'provider_customer_id', kind: 'optional_text' },
  { name: 'provider_subscription_id', kind: 'optional_text' },
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
  { name: 'cancel_at_period_end', kind: 'boolean' },
] as const satisfies readonly ReadColumn[];

const PLAN_CODE_COLUMNS = [{ name: 'code', kind: 'text' }] as const satisfies readonly ReadColumn[];

const SUBSCRIPTION_NAMES = SUBSCRIPTION_COLUMNS.map((column) => column.name).join(', ');

interface SubscriptionRow {
  readonly id: string;
  readonly tenantId: string;
  readonly planCode: string;
  readonly status: string;
  readonly providerCustomerId: string | null;
  readonly providerSubscriptionId: string | null;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly cancelAtPeriodEnd: boolean;
}

                                                                                      
interface Subject {
                                                                           
  readonly providerSubscriptionId: string | null;
                                                    
  readonly providerCustomerId: string | null;
  readonly planCode: string | null;
  readonly priceId: string | null;
                                                              
  readonly status: string | null;
  readonly periodStart: Date | null;
  readonly periodEnd: Date | null;
  readonly cancelAtPeriodEnd: boolean | null;
                                                                                             
  readonly sessionTenantId: string | null;
}

type Period =
  | { readonly kind: 'none' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'bounds'; readonly start: Date; readonly end: Date };

                                                                          
type CustomerMatch =
  | { readonly kind: 'none' }
  | { readonly kind: 'one'; readonly row: SubscriptionRow }
  | { readonly kind: 'ambiguous' };

export class ProviderEventEffects implements ProviderEventEffect {
  constructor(
    private readonly configuration: ServiceConfiguration,
    private readonly clock: Clock,
    private readonly reads: ReadLayer,
  ) {}

     
                                                                    
    
                                                                                               
                                                                                             
                                                                                                
                                                       
     
  async apply(transaction: Transaction, event: ProviderEvent): Promise<ProviderEventOutcome> {
    const subject = readSubject(event);
    const row = await this.findRow(transaction, subject);
    if (row === undefined) {
      return 'ignored';
    }

    const next = await this.nextRow(event.type, row, subject);
    if (next === null) {
      return 'ignored';
    }

    if (!changed(row, next)) {
      return 'ignored';
    }

    await this.write(transaction, row.id, next);
    if (next.planCode !== row.planCode) {
      await this.recordPlanChange(transaction, row, next);
    }
    return 'applied';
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
        return this.subscriptionUpdate(row, subject);
      case SUBSCRIPTION_DELETED:
        return this.deletion(row);
      default:
        return null;
    }
  }

     
                                                                        
    
                                                                                               
                                                                                              
                                                                              
     
  private async checkoutCompletion(
    row: SubscriptionRow,
    subject: Subject,
  ): Promise<SubscriptionRow | null> {
    const planCode = await this.resolvePlan(subject);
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

    const planCode = namesPlan(subject) ? await this.resolvePlan(subject) : row.planCode;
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

     
                                                                                   
    
                                                                                               
                                                                                             
                                                                                               
                        
     
  private async resolvePlan(subject: Subject): Promise<string | null> {
    if (subject.priceId !== null) {
      return subject.priceId === this.configuration.stripePlanPriceIdPro ? PAID_PLAN_CODE : null;
    }

    if (subject.planCode !== null) {
      return (await this.planExists(subject.planCode)) ? subject.planCode : null;
    }

    return null;
  }

  private async planExists(planCode: string): Promise<boolean> {
    const codes = await this.reads.catalogue(PLAN_CODE_COLUMNS, (values) => values.code);
    return codes.includes(planCode);
  }

     
                                            
    
                                                                                                
                                                                                                 
                                                                                    
    
                                                                                              
                                                                                                 
                                                           
     
  private async findRow(
    transaction: Transaction,
    subject: Subject,
  ): Promise<SubscriptionRow | undefined> {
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

                                                                  
  private async rowByProviderSubscription(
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

                                                              
  private async rowByProviderCustomer(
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

     
                                            
    
                                                                                            
                                                                                         
                                                                                             
                                                                                          
     
  private async recordPlanChange(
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

  private async write(
    transaction: Transaction,
    subscriptionId: string,
    next: SubscriptionRow,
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
              updated_at = $9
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
        this.clock.now(),
      ],
    );
  }
}

   
                                                                                  
  
                                                                                                 
                                                                                         
                                   
   
function readSubject(event: ProviderEvent): Subject {
  const data = recordOf(event.payload['data']);
  const object = data === null ? null : recordOf(data['object']);
  if (object === null) {
    return emptySubject();
  }

  const metadata = recordOf(object['metadata']);
  return {
    providerSubscriptionId:
      event.type === CHECKOUT_COMPLETED ? textOf(object['subscription']) : textOf(object['id']),
    providerCustomerId: textOf(object['customer']),
    planCode:
      metadata === null ? null : (textOf(metadata['plan_code']) ?? textOf(metadata['planCode'])),
    priceId: priceOf(object),
    status: statusOf(object),
    periodStart: instantOf(object['current_period_start']),
    periodEnd: instantOf(object['current_period_end']),
    cancelAtPeriodEnd:
      object['cancel_at_period_end'] === true
        ? true
        : object['cancel_at_period_end'] === false
          ? false
          : null,
    sessionTenantId: sessionTenantOf(metadata),
  };
}

                                    
function emptySubject(): Subject {
  return {
    providerSubscriptionId: null,
    providerCustomerId: null,
    planCode: null,
    priceId: null,
    status: null,
    periodStart: null,
    periodEnd: null,
    cancelAtPeriodEnd: null,
    sessionTenantId: null,
  };
}

   
                                                                 
  
                                                                                                 
                                                                                         
                                                                          
   
function sessionTenantOf(metadata: Record<string, unknown> | null): string | null {
  if (metadata === null) {
    return null;
  }
  const tenantId = textOf(metadata['tenantId']);
  if (tenantId === null || textOf(metadata['planCode']) === null) {
    return null;
  }
  return tenantId;
}

function priceOf(object: Record<string, unknown>): string | null {
  const items: unknown = object['line_items'];
  if (!Array.isArray(items)) {
    return null;
  }
  const first: unknown = items[0];
  if (!isRecord(first)) {
    return null;
  }
  return textOf(first['price']);
}

                                                                            
function statusOf(object: Record<string, unknown>): string | null {
  const status = textOf(object['status']);
  return status !== null && (STATUSES as readonly string[]).includes(status) ? status : null;
}

function periodOf(subject: Subject): Period {
  const { periodStart, periodEnd } = subject;
  if (periodStart === null && periodEnd === null) {
    return { kind: 'none' };
  }
  if (periodStart === null || periodEnd === null) {
    return { kind: 'invalid' };
  }
  if (periodStart.getTime() >= periodEnd.getTime()) {
    return { kind: 'invalid' };
  }
  return { kind: 'bounds', start: periodStart, end: periodEnd };
}

   
                                            
  
                                                                                                 
                                                                                                
                                                                                                
                                                                                           
   
function periodHeld(
  row: SubscriptionRow,
  period: Period,
  fallback: { readonly start: Date; readonly end: Date },
): { readonly start: Date; readonly end: Date } {
  if (period.kind !== 'bounds') {
    return fallback;
  }
  if (
    sameToTheSecond(row.periodStart, period.start) &&
    sameToTheSecond(row.periodEnd, period.end)
  ) {
    return { start: row.periodStart, end: row.periodEnd };
  }
  return { start: period.start, end: period.end };
}

                                                                                                    
function sameToTheSecond(left: Date, right: Date): boolean {
  return Math.floor(left.getTime() / 1000) === Math.floor(right.getTime() / 1000);
}

function namesPlan(subject: Subject): boolean {
  return subject.priceId !== null || subject.planCode !== null;
}

function changed(row: SubscriptionRow, next: SubscriptionRow): boolean {
  return (
    row.planCode !== next.planCode ||
    row.status !== next.status ||
    row.providerCustomerId !== next.providerCustomerId ||
    row.providerSubscriptionId !== next.providerSubscriptionId ||
    row.periodStart.getTime() !== next.periodStart.getTime() ||
    row.periodEnd.getTime() !== next.periodEnd.getTime() ||
    row.cancelAtPeriodEnd !== next.cancelAtPeriodEnd
  );
}

function toSubscription(values: ReadValues<typeof SUBSCRIPTION_COLUMNS>): SubscriptionRow {
  return {
    id: values.id,
    tenantId: values.tenant_id,
    planCode: values.plan_code,
    status: values.status,
    providerCustomerId: values.provider_customer_id,
    providerSubscriptionId: values.provider_subscription_id,
    periodStart: values.current_period_start,
    periodEnd: values.current_period_end,
    cancelAtPeriodEnd: values.cancel_at_period_end,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

                                                       
function recordOf(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

                                                        
function textOf(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

                                                                  
function instantOf(value: unknown): Date | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value * 1000);
  }
  if (typeof value === 'string' && value !== '') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}
