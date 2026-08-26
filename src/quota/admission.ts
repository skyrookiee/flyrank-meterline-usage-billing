import type { PlanTerms } from '../costing/plan-catalogue';
import type { OverageTerms } from '../costing/cost-engine';
import type { ErrorDetails, UsageDimension } from '../errors/catalogue';
import { ServiceError } from '../errors/service-error';
import type { DimensionLimits } from './plan-changes';
import type { SubscriptionState } from './subscription';

   
                      
  
                                                                                               
                                                                                      
                                                                                        
                                                      
  
                                                                                               
                                                                                               
                                                                                            
                                                              
   

                                                                                           
export const DEFAULT_OUTPUT_TOKEN_BUDGET = 4000;

export interface Reservation {
  readonly apiCall: number;
  readonly aiToken: number;
}

export type BillableRequest =
  | { readonly kind: 'api_call' }
  | {
      readonly kind: 'ai_token';
      readonly estimatedInputTokens: number;
      readonly reservedCostNano: number;
    };

                                                              
export interface CommittedUsage {
  readonly apiCall: number;
  readonly aiToken: number;
  readonly costNano: number;
}

export interface AdmissionFacts {
  readonly subscription: SubscriptionState;
  readonly plan: PlanTerms;
                                                                               
  readonly limits: DimensionLimits;
  readonly catalogue: readonly PlanTerms[];
  readonly committed: CommittedUsage;
  readonly request: BillableRequest;
  readonly outputTokenBudget: number;
  readonly now: Date;
}

export type AdmissionOutcome =
  | { readonly admitted: true; readonly overage: OverageTerms | undefined }
  | { readonly admitted: false; readonly error: ServiceError };

                                                                              
export interface DimensionAllowance {
  readonly dimension: UsageDimension;
  readonly used: number;
  readonly limit: number;
  readonly remaining: number;
}

   
                                          
  
                                                                                           
                                                                                               
                                                                                          
   
export function remainingAllowance(limit: number, used: number): number {
  return limit - used;
}

   
                                         
  
                                                                                            
                                                                                              
                                                                                          
                                            
   
export function reservationFor(request: BillableRequest, outputTokenBudget: number): Reservation {
  if (request.kind === 'api_call') {
    return { apiCall: 1, aiToken: 0 };
  }
  return { apiCall: 1, aiToken: request.estimatedInputTokens + outputTokenBudget };
}

   
                                                  
  
                                                                                          
                                                                                           
                                                                                              
                                                
  
                                                                                              
                     
   
export function decideAdmission(facts: AdmissionFacts): AdmissionOutcome {
  if (facts.subscription.status !== 'active') {
    return {
      admitted: false,
      error: new ServiceError(
        'PLAN_INACTIVE',
        'The subscription is not active; payment or activation is required.',
        { status: facts.subscription.status, plan: facts.subscription.planCode },
      ),
    };
  }

  const reservation = reservationFor(facts.request, facts.outputTokenBudget);

  for (const dimension of dimensionsOf(facts.request)) {
    const used = usedOf(facts.committed, dimension);
    const limit = limitOf(facts, dimension);
    const reserved = reservedOf(reservation, dimension);
    if (used + reserved <= limit) {
      continue;
    }
                                                                                             
                                                                                             
    if (facts.plan.overagePriceNano !== null) {
      continue;
    }
    return allowanceRefusal(facts, dimension, used, limit, reserved);
  }

  if (facts.request.kind === 'ai_token') {
    const used = facts.committed.costNano;
    const limit = facts.plan.costBudgetNano;
    const remaining = limit - used;
    if (facts.request.reservedCostNano > remaining) {
      return budgetRefusal(facts, used, limit, remaining);
    }
  }

  return { admitted: true, overage: overageOf(facts) };
}

   
                                               
  
                                                                                             
                                                               
   
function overageOf(facts: AdmissionFacts): OverageTerms | undefined {
  if (facts.plan.overagePriceNano === null) {
    return undefined;
  }

  const dimension = facts.request.kind === 'api_call' ? 'api_call' : 'ai_token';
  const used = usedOf(facts.committed, dimension);
  const limit = limitOf(facts, dimension);

  return { price: facts.plan.overagePriceNano, covered: Math.max(0, limit - used) };
}

   
                                                                                          
           
  
                                                                                             
                                                                     
   
export function planThatWouldCover(
  catalogue: readonly PlanTerms[],
  dimension: UsageDimension,
  needed: number,
): PlanTerms | undefined {
  return lowest(
    catalogue.filter((plan) => planLimitOf(plan, dimension) >= needed),
    (plan) => planLimitOf(plan, dimension),
  );
}

                                                                                         
export function planThatWouldCoverCost(
  catalogue: readonly PlanTerms[],
  neededCostNano: number,
): PlanTerms | undefined {
  return lowest(
    catalogue.filter((plan) => plan.costBudgetNano >= neededCostNano),
    (plan) => plan.costBudgetNano,
  );
}

function allowanceRefusal(
  facts: AdmissionFacts,
  dimension: UsageDimension,
  used: number,
  limit: number,
  reserved: number,
): AdmissionOutcome {
  const upgrade = planThatWouldCover(facts.catalogue, dimension, used + reserved);
  const details = refusalDetails(facts, dimension, used, limit, limit - used, reserved, upgrade);

  if (upgrade !== undefined) {
    return {
      admitted: false,
      error: new ServiceError(
        'PLAN_LIMIT_EXCEEDED',
        `This request does not fit the ${facts.plan.name} plan allowance. Upgrade to ${upgrade.name} to continue.`,
        details,
      ),
    };
  }

  return {
    admitted: false,
    error: new ServiceError(
      'QUOTA_EXHAUSTED',
      `The ${dimensionLabel(dimension)} allowance for this period is exhausted.`,
      details,
      { 'Retry-After': String(retryAfterSeconds(facts)) },
    ),
  };
}

function budgetRefusal(
  facts: AdmissionFacts,
  used: number,
  limit: number,
  remaining: number,
): AdmissionOutcome {
  const reserved = facts.request.kind === 'ai_token' ? facts.request.reservedCostNano : 0;
  const upgrade = planThatWouldCoverCost(facts.catalogue, used + reserved);
  const details = refusalDetails(facts, 'ai_token', used, limit, remaining, reserved, upgrade);

  return {
    admitted: false,
    error: new ServiceError(
      'BUDGET_EXCEEDED',
      "The request's reserved cost exceeds the remaining cost budget.",
      details,
    ),
  };
}

   
                                        
  
                                                                                           
                                                              
   
function refusalDetails(
  facts: AdmissionFacts,
  dimension: UsageDimension,
  used: number,
  limit: number,
  remaining: number,
  reserved: number,
  upgrade: PlanTerms | undefined,
): ErrorDetails {
  const decision = {
    dimension,
    used,
    limit,
    remaining,
    reserved,
    plan: facts.plan.code,
    upgradeAvailable: upgrade !== undefined,
  };

  return {
    ...decision,
    ...(upgrade === undefined ? {} : { requiredPlan: upgrade.code }),
    periodStart: facts.subscription.periodStart.toISOString(),
    periodEnd: facts.subscription.periodEnd.toISOString(),
    resetAt: facts.subscription.periodEnd.toISOString(),
  };
}

                                                                                         
function retryAfterSeconds(facts: AdmissionFacts): number {
  const remaining = facts.subscription.periodEnd.getTime() - facts.now.getTime();
  return Math.max(0, Math.ceil(remaining / 1000));
}

function dimensionsOf(request: BillableRequest): readonly UsageDimension[] {
  return request.kind === 'api_call' ? ['api_call'] : ['api_call', 'ai_token'];
}

                                                         
function usedOf(committed: CommittedUsage, dimension: UsageDimension): number {
  return dimension === 'api_call' ? committed.apiCall : committed.aiToken;
}

function limitOf(facts: AdmissionFacts, dimension: UsageDimension): number {
  return dimension === 'api_call' ? facts.limits.apiCall : facts.limits.aiToken;
}

                                                                         
function planLimitOf(plan: PlanTerms, dimension: UsageDimension): number {
  return dimension === 'api_call' ? plan.apiCallLimit : plan.aiTokenLimit;
}

function reservedOf(reservation: Reservation, dimension: UsageDimension): number {
  return dimension === 'api_call' ? reservation.apiCall : reservation.aiToken;
}

function dimensionLabel(dimension: UsageDimension): string {
  return dimension === 'api_call' ? 'API-call' : 'AI-token';
}

                                                                                   
function lowest(
  plans: readonly PlanTerms[],
  size: (plan: PlanTerms) => number,
): PlanTerms | undefined {
  return [...plans].sort(
    (left, right) => size(left) - size(right) || left.code.localeCompare(right.code),
  )[0];
}
