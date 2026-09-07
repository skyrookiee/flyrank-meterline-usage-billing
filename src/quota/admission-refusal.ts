   
                                                                                   
  
                                                                                
                                                                                     
                                                                                   
                                                       
   

import type { PlanTerms } from '../costing/plan-catalogue';
import type { ErrorDetails } from '../errors/catalogue';
import type { UsageDimension } from '../errors/catalogue';
import { ServiceError } from '../errors/service-error';

import type {
  AdmissionFacts,
  AdmissionOutcome,
  BillableRequest,
  CommittedUsage,
  Reservation,
} from './admission';

   
                                                                                          
           
  
                                                                                             
                                                                     
   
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

export function allowanceRefusal(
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

export function budgetRefusal(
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

   
                                        
  
                                                                                           
                                                              
   
export function refusalDetails(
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

                                                                                         
export function retryAfterSeconds(facts: AdmissionFacts): number {
  const remaining = facts.subscription.periodEnd.getTime() - facts.now.getTime();
  return Math.max(0, Math.ceil(remaining / 1000));
}

export function dimensionsOf(request: BillableRequest): readonly UsageDimension[] {
  return request.kind === 'api_call' ? ['api_call'] : ['api_call', 'ai_token'];
}

                                                         
export function usedOf(committed: CommittedUsage, dimension: UsageDimension): number {
  return dimension === 'api_call' ? committed.apiCall : committed.aiToken;
}

export function limitOf(facts: AdmissionFacts, dimension: UsageDimension): number {
  return dimension === 'api_call' ? facts.limits.apiCall : facts.limits.aiToken;
}

                                                                         
export function planLimitOf(plan: PlanTerms, dimension: UsageDimension): number {
  return dimension === 'api_call' ? plan.apiCallLimit : plan.aiTokenLimit;
}

export function reservedOf(reservation: Reservation, dimension: UsageDimension): number {
  return dimension === 'api_call' ? reservation.apiCall : reservation.aiToken;
}

export function dimensionLabel(dimension: UsageDimension): string {
  return dimension === 'api_call' ? 'API-call' : 'AI-token';
}

                                                                                   
export function lowest(
  plans: readonly PlanTerms[],
  size: (plan: PlanTerms) => number,
): PlanTerms | undefined {
  return [...plans].sort(
    (left, right) => size(left) - size(right) || left.code.localeCompare(right.code),
  )[0];
}
