import type { Clock } from '../clock';
import type { Transaction } from '../database/database-client';
import type { ReadColumn } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';
import { ServiceError } from '../errors/service-error';
import type {
  AdmissionOutcome,
  BillableRequest,
  CommittedUsage,
  DimensionAllowance,
  PlanTerms,
  SubscriptionState,
} from './admission';
import { decideAdmission, remainingAllowance } from './admission';

   
                                                                   
  
                                                                                               
                                                                                             
                                                  
  
                                                                                         
                                                                                           
          
   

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

const SUBSCRIPTION_COLUMNS = [
  { name: 'plan_code', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

const PLAN_COLUMNS = [
  { name: 'code', kind: 'text' },
  { name: 'name', kind: 'text' },
  { name: 'monthly_api_call_limit', kind: 'integer' },
  { name: 'monthly_ai_token_limit', kind: 'integer' },
  { name: 'monthly_cost_budget_nano', kind: 'amount' },
] as const satisfies readonly ReadColumn[];

export class QuotaService {
  constructor(
    private readonly usage: CommittedUsageReader,
    private readonly reads: Pick<ReadLayer, 'list' | 'catalogue' | 'lockSubscription'>,
    private readonly clock: Clock,
    private readonly outputTokenBudget: number,
    private readonly database: TransactionRunner,
  ) {}

     
                                                                              
    
                                                                                          
                                                                                           
                                                                                           
                                               
    
                                                                                         
     
  async admit(tenantId: string, request: BillableRequest): Promise<AdmissionOutcome> {
    return this.database.transaction(async () => {
      const locked = await this.reads.lockSubscription(tenantId);
      if (!locked) {
        throw new ServiceError('INTERNAL_ERROR', 'The subscription could not be read.');
      }

      const subscription = await this.subscriptionOf(tenantId);
      const plan = await this.planOf(subscription);

      return decideAdmission({
        subscription,
        plan,
        catalogue: await this.catalogue(),
        committed: await this.committedOf(tenantId, request, subscription),
        request,
        outputTokenBudget: this.outputTokenBudget,
        now: this.clock.now(),
      });
    });
  }

     
                                                                            
    
                                                                                              
                                                                                    
     
  async periodAllowance(tenantId: string): Promise<DimensionAllowance[]> {
    const subscription = await this.subscriptionOf(tenantId);
    const plan = await this.planOf(subscription);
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
    const subscriptions = await this.reads.list(
      tenantId,
      'subscriptions',
      SUBSCRIPTION_COLUMNS,
      (values) => ({
        planCode: values.plan_code,
        status: values.status,
        periodStart: values.current_period_start,
        periodEnd: values.current_period_end,
      }),
    );

    const subscription = subscriptions[0];
    if (subscription === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The subscription could not be read.');
    }
    return subscription;
  }

  private async planOf(subscription: SubscriptionState): Promise<PlanTerms> {
    const catalogue = await this.catalogue();
    const plan = catalogue.find((candidate) => candidate.code === subscription.planCode);
    if (plan === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The plan could not be read.');
    }
    return plan;
  }

  private async catalogue(): Promise<PlanTerms[]> {
    return this.reads.catalogue(PLAN_COLUMNS, (values) => ({
      code: values.code,
      name: values.name,
      apiCallLimit: values.monthly_api_call_limit,
      aiTokenLimit: values.monthly_ai_token_limit,
      costBudgetNano: values.monthly_cost_budget_nano,
    }));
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
