   
                                                     
  
                                                                                     
                                                                                    
                                                                                  
   

import type { Cost } from '../costing/cost-engine';
import type { PlanTerms } from '../costing/plan-catalogue';
import type { EventIdentity } from './usage-ledger';
import type { UsageEvent } from './usage-ledger';
import type { OverageTerms } from '../costing/cost-engine';
import type { PriceSet } from '../costing/plan-catalogue';
import type { AdmissionOutcome } from '../quota/admission';
import type { BillableRequest } from '../quota/admission';
import type { DimensionUsage } from './usage-ledger';
import type { EventRequest } from './usage-ledger';
import type { WriteOutcome } from './usage-ledger';

export interface WorkOutcome {
  readonly quantity: number;
                                                                                     
  readonly detail: Record<string, unknown> | null;
  readonly provider: string;
                                                                     
  readonly providerRequestId: string | null;
}

export interface MeteringRequest<
  Outcome extends WorkOutcome = WorkOutcome,
  Priced extends Cost = Cost,
> {
  readonly tenantId: string;
  readonly idempotencyKey: string;
                                                             
  readonly requestFingerprint: string;
  readonly billable: BillableRequest;
                                                                          
  readonly work: () => Promise<Outcome>;
                                                                      
  readonly price: (prices: PriceSet, outcome: Outcome, overage: OverageTerms | undefined) => Priced;
  readonly answer: (parts: AnswerParts<Outcome, Priced>) => Record<string, unknown>;
}

export interface AnswerParts<
  Outcome extends WorkOutcome = WorkOutcome,
  Priced extends Cost = Cost,
> {
  readonly usageEvent: Record<string, unknown>;
  readonly outcome: Outcome;
  readonly cost: Priced;
                                             
  readonly usage: UsageBlock;
}

export interface MeteringAnswer {
  readonly status: number;
  readonly body: string;
                                                                                     
  readonly replayed: boolean;
}

export interface EventLedger {
                                          
  find(tenantId: string, idempotencyKey: string): Promise<UsageEvent | undefined>;
                                                                           
  periodUsage(tenantId: string, periodStart: Date): Promise<DimensionUsage[]>;
  record(
    request: EventRequest,
    response: (identity: EventIdentity) => Record<string, unknown>,
  ): Promise<WriteOutcome>;
}

export interface AdmissionDecider {
                                                                                  
  admit(tenantId: string, request: BillableRequest): Promise<AdmissionOutcome>;
                                                                                         
  reserve?(
    tenantId: string,
    request: BillableRequest,
    idempotencyKey: string,
  ): Promise<AdmissionOutcome>;
                                                                               
  release?(tenantId: string, idempotencyKey: string): Promise<void>;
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
