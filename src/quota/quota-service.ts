import type { Clock } from '../clock';
import type { PlanCatalogue, PlanTerms } from '../costing/plan-catalogue';
import type { Transaction } from '../database/database-client';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';
import type { TenantStatusReader } from '../identity/tenant-status';
import type {
  AdmissionOutcome,
  BillableRequest,
  CommittedUsage,
  DimensionAllowance,
} from './admission';
import { decideAdmission, remainingAllowance } from './admission';
import { periodLimits } from './plan-changes';
import type { SubscriptionState } from './subscription';
import { readSubscription } from './subscription';

   
                                                                   
  
                                                                                               
                                                                                             
                                                  
  
                                                                                         
                                                                                           
                                                                                                
                                                 
   

export interface CommittedUsageReader {
                                                                         
  committedUsage(
    tenantId: string,
    dimension: string,
    periodStart: Date,
  ): Promise<{ readonly quantity: number; readonly costNano: number }>;
}

export interface TransactionRunner {
  transaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
}

                                                               
export interface ReservationUsage {
  readonly apiCall: number;
  readonly aiToken: number;
  readonly costNano: number;
}

                                                                  
export interface ReservationStore {
  active(tenantId: string, periodStart: Date): Promise<ReservationUsage>;
  hold(
    tenantId: string,
    idempotencyKey: string,
    request: BillableRequest,
    periodStart: Date,
  ): Promise<void>;
  release(tenantId: string, idempotencyKey: string): Promise<void>;
}

const NOTHING_RESERVED: ReservationUsage = { apiCall: 0, aiToken: 0, costNano: 0 };

export class QuotaService {
  constructor(
    private readonly usage: CommittedUsageReader,
    private readonly reads: Pick<ReadLayer, 'list' | 'listScoped' | 'lockSubscription'>,
    private readonly catalogue: PlanCatalogue,
    private readonly clock: Clock,
    private readonly outputTokenBudget: number,
    private readonly database: TransactionRunner,
    private readonly tenants: TenantStatusReader,
    private readonly reservations?: ReservationStore,
  ) {}

     
                                                                              
    
                                                                                          
                                                                                           
                                                                                           
                                               
    
                                                                                         
     
  async admit(tenantId: string, request: BillableRequest): Promise<AdmissionOutcome> {
    return this.database.transaction(async () => {
      const locked = await this.reads.lockSubscription(tenantId);
      if (!locked) {
        throw new ServiceError('INTERNAL_ERROR', 'The subscription could not be read.');
      }

      const subscription = await this.subscriptionOf(tenantId);
      const catalogue = await this.catalogue.all();
      const plan = planOf(catalogue, subscription);
      const committed = await this.committedOf(tenantId, request, subscription);
      const active = this.reservations
        ? await this.reservations.active(tenantId, subscription.periodStart)
        : NOTHING_RESERVED;

      return decideAdmission({
        subscription,
        tenantStatus: await this.tenants.status(tenantId),
        plan,
        limits: await periodLimits(this.reads, tenantId, subscription, plan, catalogue),
        catalogue,
        committed: withReservations(committed, active),
        request,
        outputTokenBudget: this.outputTokenBudget,
        now: this.clock.now(),
      });
    });
  }

     
                                                              
    
                                                                                       
                                                                                       
                                                                                        
                                                                           
     
  async reserve(
    tenantId: string,
    request: BillableRequest,
    idempotencyKey: string,
  ): Promise<AdmissionOutcome> {
    return this.database.transaction(async () => {
      const locked = await this.reads.lockSubscription(tenantId);
      if (!locked) {
        throw new ServiceError('INTERNAL_ERROR', 'The subscription could not be read.');
      }

      const subscription = await this.subscriptionOf(tenantId);
      const catalogue = await this.catalogue.all();
      const plan = planOf(catalogue, subscription);
      const committed = await this.committedOf(tenantId, request, subscription);
      const active = this.reservations
        ? await this.reservations.active(tenantId, subscription.periodStart)
        : NOTHING_RESERVED;

      const decision = decideAdmission({
        subscription,
        tenantStatus: await this.tenants.status(tenantId),
        plan,
        limits: await periodLimits(this.reads, tenantId, subscription, plan, catalogue),
        catalogue,
        committed: withReservations(committed, active),
        request,
        outputTokenBudget: this.outputTokenBudget,
        now: this.clock.now(),
      });

      if (decision.admitted && this.reservations) {
        await this.reservations.hold(tenantId, idempotencyKey, request, subscription.periodStart);
      }

      return decision;
    });
  }

                                                                                                   
  async release(tenantId: string, idempotencyKey: string): Promise<void> {
    await this.reservations?.release(tenantId, idempotencyKey);
  }

     
                                                                            
    
                                                                                              
                                                                                    
     
  async periodAllowance(tenantId: string): Promise<DimensionAllowance[]> {
    const subscription = await this.subscriptionOf(tenantId);
    const plan = planOf(await this.catalogue.all(), subscription);
    const calls = await this.usage.committedUsage(tenantId, 'api_call', subscription.periodStart);
    const tokens = await this.usage.committedUsage(tenantId, 'ai_token', subscription.periodStart);

    return [
      {
        dimension: 'api_call',
        used: calls.quantity,
        limit: plan.apiCallLimit,
        remaining: remainingAllowance(plan.apiCallLimit, calls.quantity),
      },
      {
        dimension: 'ai_token',
        used: tokens.quantity,
        limit: plan.aiTokenLimit,
        remaining: remainingAllowance(plan.aiTokenLimit, tokens.quantity),
      },
    ];
  }

                                                                            
  private async subscriptionOf(tenantId: string): Promise<SubscriptionState> {
    return readSubscription(this.reads, tenantId);
  }

     
                                                                              
    
                                                                                         
     
  private async committedOf(
    tenantId: string,
    request: BillableRequest,
    subscription: SubscriptionState,
  ): Promise<CommittedUsage> {
    const calls = await this.usage.committedUsage(tenantId, 'api_call', subscription.periodStart);

    if (request.kind === 'api_call') {
      return { apiCall: calls.quantity, aiToken: 0, costNano: 0 };
    }

    const tokens = await this.usage.committedUsage(tenantId, 'ai_token', subscription.periodStart);
    return { apiCall: calls.quantity, aiToken: tokens.quantity, costNano: tokens.costNano };
  }
}

                                                             
function planOf(catalogue: readonly PlanTerms[], subscription: SubscriptionState): PlanTerms {
  const plan = catalogue.find((candidate) => candidate.code === subscription.planCode);
  if (plan === undefined) {
    throw new ServiceError('INTERNAL_ERROR', 'The plan could not be read.');
  }
  return plan;
}

                                                                                    
function withReservations(
  committed: CommittedUsage,
  reservations: ReservationUsage,
): CommittedUsage {
  return {
    apiCall: committed.apiCall + reservations.apiCall,
    aiToken: committed.aiToken + reservations.aiToken,
    costNano: committed.costNano + reservations.costNano,
  };
}
