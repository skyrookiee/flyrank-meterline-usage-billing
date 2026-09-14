import type { PlanTerms } from '../costing/plan-catalogue';
import type { OverageTerms } from '../costing/cost-engine';
import type { UsageDimension } from '../errors/catalogue';
import { ServiceError } from '../errors/service-error';
import type { DimensionLimits } from './plan-changes';
import type { SubscriptionState } from './subscription';
import {
  allowanceRefusal,
  budgetRefusal,
  dimensionsOf,
  usedOf,
  limitOf,
  reservedOf,
} from './admission-refusal';

export { planThatWouldCover, planThatWouldCoverCost } from './admission-refusal';

   
                      
  
                                                                                               
                                                                                      
                                                                                        
                                                      
  
                                                                                               
                                                                                               
                                                                                            
                                                              
   

                                                                                           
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
  readonly tenantStatus: string;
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
                                                                                     
                                                                      
  if (facts.tenantStatus === 'suspended') {
    return {
      admitted: false,
      error: new ServiceError(
        'TENANT_SUSPENDED',
        'The tenant is suspended, so the request is not served.',
      ),
    };
  }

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
                                                                                           
                                                                                        
                                                                                  
    if (overagePriceOf(facts, dimension) !== null) {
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
  const dimension = facts.request.kind === 'api_call' ? 'api_call' : 'ai_token';
  const price = overagePriceOf(facts, dimension);
  if (price === null) {
    return undefined;
  }

  const used = usedOf(facts.committed, dimension);
  const limit = limitOf(facts, dimension);

  return { price, covered: Math.max(0, limit - used) };
}

   
                                                             
  
                                                                                          
                                                                     
   
export function overagePriceOf(facts: AdmissionFacts, dimension: string): number | null {
  const price = facts.plan.overagePrices[dimension];
  return price === undefined ? null : price;
}
