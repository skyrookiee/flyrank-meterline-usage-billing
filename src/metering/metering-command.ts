import type { Cost } from '../costing/cost-engine';
import { renderUsd } from '../costing/cost-engine';
import type { PlanTerms, PriceSet } from '../costing/plan-catalogue';
import type { DatabaseClient } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import type { UsageDimension } from '../errors/catalogue';
import { ServiceError } from '../errors/service-error';
import type { AdmissionOutcome, BillableRequest } from '../quota/admission';
import { remainingAllowance } from '../quota/admission';
import type { SubscriptionState } from '../quota/subscription';
import { readSubscription } from '../quota/subscription';
import { classifyDelivery } from './idempotency';
import type {
  ApiCallRequest,
  DimensionUsage,
  EventIdentity,
  UsageEvent,
  WriteOutcome,
} from './usage-ledger';

   
                        
  
                                                                                       
                                                                                         
                                                                                          
                                                                                        
                                                                                       
                                                                                           
                    
  
                                                                                            
                                                                                             
                            
   

export interface WorkOutcome {
  readonly quantity: number;
                                                                                     
  readonly detail: Record<string, unknown> | null;
}

export interface MeteringRequest {
  readonly tenantId: string;
  readonly idempotencyKey: string;
                                                             
  readonly requestFingerprint: string;
  readonly billable: BillableRequest;
                                                                          
  readonly work: () => Promise<WorkOutcome>;
                                                                      
  readonly price: (prices: PriceSet, outcome: WorkOutcome) => Cost;
  readonly metadata: Record<string, unknown> | null;
}

export interface MeteringAnswer {
  readonly status: number;
  readonly body: string;
                                                                                     
  readonly replayed: boolean;
}

export interface EventLedger {
                                          
  find(tenantId: string, idempotencyKey: string): Promise<UsageEvent | undefined>;
                                                                           
  periodUsage(tenantId: string, periodStart: Date): Promise<DimensionUsage[]>;
  recordApiCall(
    request: ApiCallRequest,
    response: (identity: EventIdentity) => Record<string, unknown>,
  ): Promise<WriteOutcome>;
}

export interface AdmissionDecider {
                                                                                  
  admit(tenantId: string, request: BillableRequest): Promise<AdmissionOutcome>;
}

export interface PlanReader {
  all(): Promise<PlanTerms[]>;
}

                                              
export interface DimensionPosition {
  readonly used: number;
  readonly limit: number;
  readonly remaining: number;
  readonly costNano: number;
  readonly costUsd: string;
}

                                                               
export interface UsageBlock {
  readonly apiCall: DimensionPosition;
  readonly aiToken: DimensionPosition;
}

export class MeteringCommand {
  constructor(
    private readonly ledger: EventLedger,
    private readonly quota: AdmissionDecider,
    private readonly catalogue: PlanReader,
    private readonly reads: Pick<ReadLayer, 'list'>,
    private readonly database: Pick<DatabaseClient, 'transaction'>,
  ) {}

     
                                
    
                                                                                               
                                                                                             
                                                                                              
                  
     
  async execute(request: MeteringRequest): Promise<MeteringAnswer> {
    const existing = await this.ledger.find(request.tenantId, request.idempotencyKey);
    if (existing !== undefined) {
      return this.answerForStored(existing, request.requestFingerprint);
    }

    return this.database.transaction(async () => {
      const decision = await this.quota.admit(request.tenantId, request.billable);
      if (!decision.admitted) {
        throw decision.error;
      }

      const subscription = await readSubscription(this.reads, request.tenantId);
      const plan = this.planOf(await this.catalogue.all(), subscription);

      const outcome = await request.work();
      const cost = request.price(plan.prices, outcome);
      const usage = await this.usageBlock(request, subscription, plan, outcome, cost);

      const written = await this.ledger.recordApiCall(
        {
          tenantId: request.tenantId,
          idempotencyKey: request.idempotencyKey,
          requestFingerprint: request.requestFingerprint,
          costNano: cost.costNano,
          pricingVersion: cost.pricingVersion,
          metadata: request.metadata,
        },
        (identity) => this.body(request, subscription, outcome, cost, usage, identity),
      );

      if (written.outcome === 'already present') {
        return this.answerForStored(written.event, request.requestFingerprint);
      }

      return { status: 201, body: written.event.responseSnapshot, replayed: false };
    });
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

     
                                                                                  
    
                                                                                              
                                                                                             
                                                                                              
                                                                                            
     
  private async usageBlock(
    request: MeteringRequest,
    subscription: SubscriptionState,
    plan: PlanTerms,
    outcome: WorkOutcome,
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

  private body(
    request: MeteringRequest,
    subscription: SubscriptionState,
    outcome: WorkOutcome,
    cost: Cost,
    usage: UsageBlock,
    identity: EventIdentity,
  ): Record<string, unknown> {
    return {
      usageEvent: {
        id: identity.id,
        dimension: request.billable.kind,
        quantity: outcome.quantity,
        costNano: cost.costNano,
        costUsd: renderUsd(cost.costNano),
        periodStart: subscription.periodStart.toISOString(),
        periodEnd: subscription.periodEnd.toISOString(),
        idempotencyKey: request.idempotencyKey,
        createdAt: identity.createdAt.toISOString(),
      },
      usage: {
        apiCall: usage.apiCall,
        aiToken: usage.aiToken,
      },
    };
  }

                                                               
  private planOf(catalogue: readonly PlanTerms[], subscription: SubscriptionState): PlanTerms {
    const plan = catalogue.find((candidate) => candidate.code === subscription.planCode);
    if (plan === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The plan could not be read.');
    }
    return plan;
  }
}
