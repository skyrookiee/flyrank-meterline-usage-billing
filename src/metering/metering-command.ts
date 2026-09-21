   
                        
  
                                                                               
                                                                                   
                                                                                     
                           
   

import type { Cost } from '../costing/cost-engine';
import { renderUsd } from '../costing/cost-engine';
import type { PlanTerms } from '../costing/plan-catalogue';
import { planOf } from '../costing/plan-catalogue';
import type { DatabaseClient } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import type { UsageDimension } from '../errors/catalogue';
import { ServiceError } from '../errors/service-error';
import type { Metrics } from '../observability/metrics';
import { remainingAllowance } from '../quota/admission';
import type { AdmissionOutcome, BillableRequest } from '../quota/admission';
import type { SubscriptionState } from '../quota/subscription';
import { readSubscription } from '../quota/subscription';
import { classifyDelivery } from './idempotency';
import type { QuotaAlertWriter } from './quota-alert-store';
import { crossedThresholds } from './quota-threshold';
import type { EventIdentity } from './usage-ledger';
import type { UsageEvent } from './usage-ledger';
import type {
  WorkOutcome,
  MeteringRequest,
  MeteringAnswer,
  EventLedger,
  AdmissionDecider,
  PlanReader,
  DimensionPosition,
  UsageBlock,
} from './metering-command-types';

export * from './metering-command-types';

export class MeteringCommand {
  constructor(
    private readonly ledger: EventLedger,
    private readonly quota: AdmissionDecider,
    private readonly catalogue: PlanReader,
    private readonly reads: Pick<ReadLayer, 'list'>,
    private readonly database: Pick<DatabaseClient, 'transaction'>,
    private readonly alerts: QuotaAlertWriter,
    private readonly metrics?: Pick<Metrics, 'increment'>,
  ) {}

     
                                
    
                                                                                               
                                                                                             
                                                                                              
                  
     
  async execute<Outcome extends WorkOutcome, Priced extends Cost>(
    request: MeteringRequest<Outcome, Priced>,
  ): Promise<MeteringAnswer> {
    const replayed = await this.replay(
      request.tenantId,
      request.idempotencyKey,
      request.requestFingerprint,
    );
    if (replayed !== undefined) {
      return replayed;
    }

                                                                                        
                                                                                      
                                                                                    
                   
    const decision = this.quota.reserve
      ? await this.quota.reserve(request.tenantId, request.billable, request.idempotencyKey)
      : await this.quota.admit(request.tenantId, request.billable);
    if (!decision.admitted) {
      this.metrics?.increment('quota_refusals_total', { code: decision.error.code });
      throw decision.error;
    }

    let outcome: Outcome;
    try {
      outcome = await request.work();
    } catch (error) {
      if (error instanceof ServiceError) {
        this.metrics?.increment('provider_failures_total', { code: error.code });
      }
      await this.releaseReservation(request.tenantId, request.idempotencyKey);
      throw error;
    }

    try {
      return await this.database.transaction(async () => {
        const subscription = await readSubscription(this.reads, request.tenantId);
        const plan = planOf(await this.catalogue.all(), subscription.planCode);
        const cost = request.price(plan.prices, outcome, decision.overage);
        const usage = await this.usageBlock(request, subscription, plan, outcome, cost);

        const written = await this.ledger.record(
          {
            tenantId: request.tenantId,
            idempotencyKey: request.idempotencyKey,
            requestFingerprint: request.requestFingerprint,
            costNano: cost.costNano,
            pricingVersion: cost.pricingVersion,
            dimension: request.billable.kind,
            quantity: outcome.quantity,
            provider: outcome.provider,
            providerRequestId: outcome.providerRequestId,
            usageDetail: outcome.detail,
          },
          (identity) =>
            request.answer({
              usageEvent: this.usageEvent(request, subscription, outcome, cost, identity),
              outcome,
              cost,
              usage,
            }),
        );

        await this.releaseReservation(request.tenantId, request.idempotencyKey);

        if (written.outcome === 'already present') {
          return this.answerForStored(written.event, request.requestFingerprint);
        }

        this.metrics?.increment('meter_events_total', { dimension: request.billable.kind });
        if (request.billable.kind === 'ai_token') {
          this.metrics?.increment('ai_cost_nano_total', {}, cost.costNano);
        }

        await this.raiseQuotaNotices(request.tenantId, usage, subscription);

        return { status: 201, body: written.event.responseSnapshot, replayed: false };
      });
    } catch (error) {
      await this.releaseReservation(request.tenantId, request.idempotencyKey);
      throw error;
    }
  }

                                                                                            
  private async releaseReservation(tenantId: string, idempotencyKey: string): Promise<void> {
    await this.quota.release?.(tenantId, idempotencyKey).catch(() => undefined);
  }

     
                                                        
    
                                                                                              
                                                                                                
                                                                                             
             
     
  private async raiseQuotaNotices(
    tenantId: string,
    usage: UsageBlock,
    subscription: SubscriptionState,
  ): Promise<void> {
    const positions = [
      { dimension: 'api_call' as const, position: usage.apiCall },
      { dimension: 'ai_token' as const, position: usage.aiToken },
    ];

    for (const { dimension, position } of positions) {
      const thresholds = crossedThresholds({
        dimension,
        used: position.used,
        limit: position.limit,
      });

      for (const threshold of thresholds) {
        await this.alerts.raise({
          tenantId,
          dimension,
          threshold,
          used: position.used,
          limit: position.limit,
          periodStart: subscription.periodStart,
          periodEnd: subscription.periodEnd,
        });
      }
    }
  }

     
                                                              
    
                                                                                            
                                                                                          
                                                                                    
     
  async replay(
    tenantId: string,
    idempotencyKey: string,
    requestFingerprint: string,
  ): Promise<MeteringAnswer | undefined> {
    const existing = await this.ledger.find(tenantId, idempotencyKey);
    if (existing === undefined) {
      return undefined;
    }
    return this.answerForStored(existing, requestFingerprint);
  }

     
                                            
    
                                                                                        
                                                                                             
     
  async planFor(tenantId: string): Promise<PlanTerms> {
    const subscription = await readSubscription(this.reads, tenantId);
    return planOf(await this.catalogue.all(), subscription.planCode);
  }

     
                                                                             
    
                                                                                        
                                                                                          
                            
     
  async quote(tenantId: string, request: BillableRequest): Promise<AdmissionOutcome> {
    return this.quota.admit(tenantId, request);
  }

     
                                                      
    
                                                                                           
                                                                                             
                                                      
     
  private answerForStored(event: UsageEvent, fingerprint: string): MeteringAnswer {
    if (classifyDelivery(event.requestFingerprint, fingerprint) === 'conflict') {
      throw new ServiceError(
        'IDEMPOTENCY_KEY_CONFLICT',
        'The idempotency key was used for a different request.',
      );
    }
    return { status: 201, body: event.responseSnapshot, replayed: true };
  }

     
                                                                                  
    
                                                                                              
                                                                                             
                                                                                              
                                                                                            
     
  private async usageBlock<Outcome extends WorkOutcome, Priced extends Cost>(
    request: MeteringRequest<Outcome, Priced>,
    subscription: SubscriptionState,
    plan: PlanTerms,
    outcome: Outcome,
    cost: Cost,
  ): Promise<UsageBlock> {
    const dimension = request.billable.kind;
    const totals = await this.ledger.periodUsage(request.tenantId, subscription.periodStart);

    const position = (name: UsageDimension): DimensionPosition => {
      const entry = totals.find((candidate) => candidate.dimension === name);
      const counted = name === dimension;
      const used = (entry?.quantity ?? 0) + (counted ? outcome.quantity : 0);
      const costNano = (entry?.costNano ?? 0) + (counted ? cost.costNano : 0);
      const limit = name === 'api_call' ? plan.apiCallLimit : plan.aiTokenLimit;

      return {
        used,
        limit,
        remaining: remainingAllowance(limit, used),
        costNano,
        costUsd: renderUsd(costNano),
      };
    };

    return { apiCall: position('api_call'), aiToken: position('ai_token') };
  }

  private usageEvent<Outcome extends WorkOutcome, Priced extends Cost>(
    request: MeteringRequest<Outcome, Priced>,
    subscription: SubscriptionState,
    outcome: Outcome,
    cost: Cost,
    identity: EventIdentity,
  ): Record<string, unknown> {
    return {
      id: identity.id,
      dimension: request.billable.kind,
      quantity: outcome.quantity,
      costNano: cost.costNano,
      costUsd: renderUsd(cost.costNano),
      periodStart: subscription.periodStart.toISOString(),
      periodEnd: subscription.periodEnd.toISOString(),
      idempotencyKey: request.idempotencyKey,
      createdAt: identity.createdAt.toISOString(),
    };
  }
}
