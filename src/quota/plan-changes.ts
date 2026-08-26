import type { PlanTerms } from '../costing/plan-catalogue';
import type { ReadLayer } from '../database/read-layer';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import type { UsageDimension } from '../errors/catalogue';
import type { SubscriptionState } from './subscription';

   
                                
  
                                                                                         
                                                                                    
                                                                                      
                                                                           
  
                                                                                              
                                                                                               
                                                                                        
                                                                    
   

export interface PlanChange {
                                                      
  readonly planFrom: string;
                                             
  readonly planTo: string;
  readonly effectiveAt: Date;
}

export interface DimensionLimits {
  readonly apiCall: number;
  readonly aiToken: number;
}

export interface SplitAllowanceFacts {
  readonly changes: readonly PlanChange[];
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly plans: readonly PlanTerms[];
  readonly planCode: string;
  readonly dimension: UsageDimension;
}

const CHANGE_COLUMNS = [
  { name: 'plan_from', kind: 'text' },
  { name: 'plan_to', kind: 'text' },
  { name: 'effective_at', kind: 'timestamp' },
] as const satisfies readonly ReadColumn[];

function toChange(values: ReadValues<typeof CHANGE_COLUMNS>): PlanChange {
  return {
    planFrom: values.plan_from,
    planTo: values.plan_to,
    effectiveAt: values.effective_at,
  };
}

   
                                                                        
  
                                                                                           
                                                                                            
                                                       
   
export function splitAllowance(facts: SplitAllowanceFacts): number {
  const periodMs = facts.periodEnd.getTime() - facts.periodStart.getTime();
  if (periodMs <= 0) {
    return 0;
  }

  const ordered = [...facts.changes].sort(
    (left, right) => left.effectiveAt.getTime() - right.effectiveAt.getTime(),
  );

                                                                                            
                                                           
  let held = ordered[0]?.planFrom ?? facts.planCode;
  let from = facts.periodStart.getTime();
  let allowance = 0n;

  for (const change of ordered) {
    const at = change.effectiveAt.getTime();
    if (at <= from) {
      held = change.planTo;
      continue;
    }
    if (at >= facts.periodEnd.getTime()) {
      break;
    }

    allowance += shareOf(limitOf(facts, held), at - from, periodMs);
    from = at;
    held = change.planTo;
  }

  allowance += shareOf(limitOf(facts, held), facts.periodEnd.getTime() - from, periodMs);

  return Number(allowance);
}

                                                                         
function shareOf(limit: number, heldMs: number, periodMs: number): bigint {
  const product = BigInt(heldMs) * BigInt(limit);
  const share = product / BigInt(periodMs);
  const remainder = product % BigInt(periodMs);

  return remainder * 2n >= BigInt(periodMs) ? share + 1n : share;
}

   
                                                                   
  
                                                                                             
                                                                                              
   
export async function periodLimits(
  reads: Pick<ReadLayer, 'listScoped'>,
  tenantId: string,
  subscription: SubscriptionState,
  plan: PlanTerms,
  plans: readonly PlanTerms[],
): Promise<DimensionLimits> {
  const changes = await reads.listScoped(
    tenantId,
    'plan_changes',
    CHANGE_COLUMNS,
    { conditions: [{ column: 'period_start', value: subscription.periodStart }] },
    toChange,
  );

  const facts = {
    changes,
    periodStart: subscription.periodStart,
    periodEnd: subscription.periodEnd,
    plans,
    planCode: plan.code,
  };

  return {
    apiCall: splitAllowance({ ...facts, dimension: 'api_call' }),
    aiToken: splitAllowance({ ...facts, dimension: 'ai_token' }),
  };
}

function limitOf(facts: SplitAllowanceFacts, code: string): number {
  const plan = facts.plans.find((candidate) => candidate.code === code);
  if (plan === undefined) {
    return 0;
  }
  return facts.dimension === 'api_call' ? plan.apiCallLimit : plan.aiTokenLimit;
}
