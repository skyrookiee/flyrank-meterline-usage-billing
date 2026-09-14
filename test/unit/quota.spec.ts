import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import type { PlanTerms } from '../../src/costing/plan-catalogue';
import { DatabaseClient } from '../../src/database/database-client';
import type { Transaction } from '../../src/database/database-client';
import { ReadLayer } from '../../src/database/read-layer';
import { ERROR_CATALOGUE } from '../../src/errors/catalogue';
import type { ServiceError } from '../../src/errors/service-error';
import {
  decideAdmission,
  planThatWouldCover,
  planThatWouldCoverCost,
  remainingAllowance,
  reservationFor,
} from '../../src/quota/admission';
import type { AdmissionFacts } from '../../src/quota/admission';
import { QuotaService } from '../../src/quota/quota-service';

   
                                              
  
                                                                                             
                                                                                       
   

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');
const NOW = new Date('2026-10-15T12:00:00.000Z');
const TENANT = '11111111-1111-4111-8111-111111111111';

const FREE: PlanTerms = {
  code: 'free',
  name: 'Free',
  apiCallLimit: 1000,
  aiTokenLimit: 100000,
  costBudgetNano: 500000000,
  prices: {
    apiCall: 2000000,
    freshInputToken: 300,
    cachedInputToken: 30,
    outputToken: 1500,
    version: 'v1',
  },
  overagePriceNano: null,
  overagePrices: {},
  isActive: true,
};

const PRO: PlanTerms = {
  code: 'pro',
  name: 'Pro',
  apiCallLimit: 50000,
  aiTokenLimit: 5000000,
  costBudgetNano: 2000000000,
  prices: {
    apiCall: 1000000,
    freshInputToken: 300,
    cachedInputToken: 30,
    outputToken: 1500,
    version: 'v1',
  },
  overagePriceNano: null,
  overagePrices: {},
  isActive: true,
};

const CATALOGUE: readonly PlanTerms[] = [FREE, PRO];

describe('the reservation', () => {
  it('UT-QTA-01 reserves one API call and no tokens for an API-call request', () => {
    expect(reservationFor({ kind: 'api_call' }, 4000)).toEqual({ apiCall: 1, aiToken: 0 });
  });

  it('UT-QTA-01 reserves one call, the estimated input and the output budget for an AI request', () => {
    expect(
      reservationFor(
        { kind: 'ai_token', estimatedInputTokens: 1200, reservedCostNano: 6000000 },
        4000,
      ),
    ).toEqual({
      apiCall: 1,
      aiToken: 5200,
    });
  });

  it('UT-QTA-01 reserves the output budget that is configured, not a fixed one', async () => {
    const narrow = service({ outputTokenBudget: 4000 });
    const wide = service({ outputTokenBudget: 20000 });

    const admitted = await narrow.admit(TENANT, {
      kind: 'ai_token',
      estimatedInputTokens: 90000,
      reservedCostNano: 6000000,
    });
    const refused = await wide.admit(TENANT, {
      kind: 'ai_token',
      estimatedInputTokens: 90000,
      reservedCostNano: 6000000,
    });

    expect(admitted.admitted).toBe(true);
    expect(refused.admitted).toBe(false);
  });
});

describe('the admission rule', () => {
  it('UT-QTA-02 admits a request below the allowance', () => {
    const outcome = decideAdmission(
      facts({ committed: { apiCall: 998, aiToken: 0, costNano: 0 } }),
    );

    expect(outcome.admitted).toBe(true);
  });

  it('UT-QTA-02 admits a request that lands exactly on the allowance', () => {
    const outcome = decideAdmission(
      facts({ committed: { apiCall: 999, aiToken: 0, costNano: 0 } }),
    );

    expect(outcome.admitted).toBe(true);
  });

  it('UT-QTA-02 refuses a request one above the allowance', () => {
    const outcome = decideAdmission(
      facts({ committed: { apiCall: 1000, aiToken: 0, costNano: 0 } }),
    );

    expect(outcome.admitted).toBe(false);
    expect(refusalOf(outcome).code).toBe('PLAN_LIMIT_EXCEEDED');
  });

  it('UT-QTA-02 compares every dimension the request touches', () => {
    const outcome = decideAdmission(
      facts({
        request: { kind: 'ai_token', estimatedInputTokens: 96000, reservedCostNano: 6000000 },
        committed: { apiCall: 0, aiToken: 0, costNano: 0 },
      }),
    );

    expect(outcome.admitted).toBe(true);
  });
});

describe('the decision table', () => {
  it('UT-QTA-03 refuses a suspended tenant before anything else is evaluated', () => {
    const outcome = decideAdmission(
      facts({
        tenantStatus: 'suspended',
        subscription: {
          planCode: 'free',
          status: 'past_due',
          periodStart: PERIOD_START,
          periodEnd: PERIOD_END,
        },
        committed: { apiCall: 1000, aiToken: 0, costNano: 0 },
      }),
    );

    const error = refusalOf(outcome);
    expect(error.code).toBe('TENANT_SUSPENDED');
    expect(ERROR_CATALOGUE[error.code]).toBe(403);
  });

  it('UT-QTA-03 refuses an inactive subscription before any dimension is evaluated', () => {
    const outcome = decideAdmission(
      facts({
        subscription: {
          planCode: 'free',
          status: 'past_due',
          periodStart: PERIOD_START,
          periodEnd: PERIOD_END,
        },
        committed: { apiCall: 1000, aiToken: 0, costNano: 0 },
      }),
    );

    const error = refusalOf(outcome);
    expect(error.code).toBe('PLAN_INACTIVE');
    expect(ERROR_CATALOGUE[error.code]).toBe(402);
    expect(error.headers).toBeUndefined();
    expect(error.details).toEqual({ status: 'past_due', plan: 'free' });
  });

  it('UT-QTA-03 refuses a request the plan does not cover with 402 and an upgrade', () => {
    const outcome = decideAdmission(
      facts({ committed: { apiCall: 1000, aiToken: 0, costNano: 0 } }),
    );

    const error = refusalOf(outcome);
    expect(error.code).toBe('PLAN_LIMIT_EXCEEDED');
    expect(ERROR_CATALOGUE[error.code]).toBe(402);
    expect(error.headers).toBeUndefined();
    expect(error.details?.upgradeAvailable).toBe(true);
    expect(error.details?.requiredPlan).toBe('pro');
  });

  it('UT-QTA-03 refuses an exhausted allowance on the highest plan with 429 and a Retry-After', () => {
    const outcome = decideAdmission(
      facts({
        subscription: {
          planCode: 'pro',
          status: 'active',
          periodStart: PERIOD_START,
          periodEnd: PERIOD_END,
        },
        plan: PRO,
        committed: { apiCall: 50000, aiToken: 0, costNano: 0 },
      }),
    );

    const error = refusalOf(outcome);
    expect(error.code).toBe('QUOTA_EXHAUSTED');
    expect(ERROR_CATALOGUE[error.code]).toBe(429);
    expect(error.headers?.['Retry-After']).toBe('1425600');
    expect(error.details?.upgradeAvailable).toBe(false);
    expect(error.details?.requiredPlan).toBeUndefined();
  });

  it('UT-QTA-03 refuses a request over the remaining cost budget with 402', () => {
    const outcome = decideAdmission(
      facts({
        request: { kind: 'ai_token', estimatedInputTokens: 1000, reservedCostNano: 2000000 },
        committed: { apiCall: 0, aiToken: 0, costNano: 499000000 },
      }),
    );

    const error = refusalOf(outcome);
    expect(error.code).toBe('BUDGET_EXCEEDED');
    expect(ERROR_CATALOGUE[error.code]).toBe(402);
    expect(error.headers).toBeUndefined();
    expect(error.details?.dimension).toBe('ai_token');
    expect(error.details?.used).toBe(499000000);
    expect(error.details?.limit).toBe(500000000);
    expect(error.details?.remaining).toBe(1000000);
    expect(error.details?.reserved).toBe(2000000);
  });

  it('UT-QTA-03 names the dimension that failed, and not another one', () => {
    const outcome = decideAdmission(
      facts({
        request: { kind: 'ai_token', estimatedInputTokens: 5000, reservedCostNano: 6000000 },
        committed: { apiCall: 1000, aiToken: 0, costNano: 0 },
      }),
    );

    const error = refusalOf(outcome);
    expect(error.code).toBe('PLAN_LIMIT_EXCEEDED');
    expect(error.details?.dimension).toBe('api_call');
  });
});

describe('the plan that carries an overage price', () => {
  const OVERAGE: PlanTerms = {
    ...FREE,
    code: 'metered',
    overagePriceNano: 5000000,
    overagePrices: { api_call: 5000000, ai_token: 5000000 },
  };

  it('UT-CST-09 admits the units beyond the allowance and names what they cost', () => {
    const outcome = decideAdmission(
      facts({
        plan: OVERAGE,
        catalogue: [OVERAGE, PRO],
        committed: { apiCall: 1000, aiToken: 0, costNano: 0 },
      }),
    );

    console.log('the decision on a plan that carries an overage price', outcome);

    expect(outcome.admitted).toBe(true);
    expect(outcome.admitted === true ? outcome.overage : undefined).toEqual({
      price: 5000000,
      covered: 0,
    });
  });

  it('UT-CST-09 still refuses a request the cost budget does not cover', () => {
    const outcome = decideAdmission(
      facts({
        plan: OVERAGE,
        catalogue: [OVERAGE, PRO],
        request: { kind: 'ai_token', estimatedInputTokens: 1000, reservedCostNano: 2000000 },
        committed: { apiCall: 0, aiToken: 0, costNano: 499000000 },
      }),
    );

    const error = refusalOf(outcome);
    expect(error.code).toBe('BUDGET_EXCEEDED');
  });

  it('UT-CST-09 leaves a plan with no overage price refusing as it always did', () => {
    const outcome = decideAdmission(
      facts({ committed: { apiCall: 1000, aiToken: 0, costNano: 0 } }),
    );

    const error = refusalOf(outcome);
    expect(error.code).toBe('PLAN_LIMIT_EXCEEDED');
  });
});

describe('the refusal body', () => {
  it('UT-QTA-04 carries every field the contract names', () => {
    const outcome = decideAdmission(
      facts({ committed: { apiCall: 1000, aiToken: 0, costNano: 0 } }),
    );

    expect(refusalOf(outcome).details).toEqual({
      dimension: 'api_call',
      used: 1000,
      limit: 1000,
      remaining: 0,
      reserved: 1,
      plan: 'free',
      upgradeAvailable: true,
      requiredPlan: 'pro',
      periodStart: PERIOD_START.toISOString(),
      periodEnd: PERIOD_END.toISOString(),
      resetAt: PERIOD_END.toISOString(),
    });
  });

  it('UT-QTA-04 reports the remaining amount as the limit minus the used amount', () => {
    const outcome = decideAdmission(
      facts({ committed: { apiCall: 1200, aiToken: 0, costNano: 0 } }),
    );

    expect(refusalOf(outcome).details?.remaining).toBe(-200);
  });

  it('UT-QTA-04 sets the reset instant to the end of the period', () => {
    const outcome = decideAdmission(
      facts({ committed: { apiCall: 1000, aiToken: 0, costNano: 0 } }),
    );

    const details = refusalOf(outcome).details;
    expect(details?.resetAt).toBe(details?.periodEnd);
  });
});

describe('the upgrade check', () => {
  it('UT-QTA-05 names the lowest plan that would have covered the request', () => {
    expect(planThatWouldCover(CATALOGUE, 'api_call', 1001)?.code).toBe('pro');
    expect(planThatWouldCover(CATALOGUE, 'ai_token', 100001)?.code).toBe('pro');
  });

  it('UT-QTA-05 answers true on the free plan and false on the pro plan', () => {
    const free = refusalOf(
      decideAdmission(facts({ committed: { apiCall: 1000, aiToken: 0, costNano: 0 } })),
    );
    const pro = refusalOf(
      decideAdmission(
        facts({
          subscription: {
            planCode: 'pro',
            status: 'active',
            periodStart: PERIOD_START,
            periodEnd: PERIOD_END,
          },
          plan: PRO,
          committed: { apiCall: 50000, aiToken: 0, costNano: 0 },
        }),
      ),
    );

    expect(free.details?.upgradeAvailable).toBe(true);
    expect(free.details?.requiredPlan).toBe('pro');
    expect(pro.details?.upgradeAvailable).toBe(false);
    expect(pro.details?.requiredPlan).toBeUndefined();
  });

  it('UT-QTA-05 consults the catalogue rather than the tenant own plan', () => {
    expect(planThatWouldCover(CATALOGUE, 'api_call', 1001)?.code).toBe('pro');
    expect(planThatWouldCover([FREE], 'api_call', 1001)).toBeUndefined();
  });

  it('UT-QTA-05 names the lowest plan whose cost budget would have covered the request', () => {
    expect(planThatWouldCoverCost(CATALOGUE, 1500000000)?.code).toBe('pro');
    expect(planThatWouldCoverCost(CATALOGUE, 2500000000)).toBeUndefined();
  });
});

describe('the quota service', () => {
  it('reads the committed usage of the dimensions the request touches, and no other', async () => {
    const read: string[] = [];
    const quota = service({ read });

    await quota.admit(TENANT, { kind: 'api_call' });

    expect(read).toEqual(['api_call']);
  });

  it('reads the committed usage of both dimensions for an AI request', async () => {
    const read: string[] = [];
    const quota = service({ read });

    await quota.admit(TENANT, {
      kind: 'ai_token',
      estimatedInputTokens: 1000,
      reservedCostNano: 6000000,
    });

    expect(read).toEqual(['api_call', 'ai_token']);
  });

  it('refuses a request against the committed usage the store holds', async () => {
    const quota = service({ committedApiCall: 1000 });

    const outcome = await quota.admit(TENANT, { kind: 'api_call' });

    expect(outcome.admitted).toBe(false);
    expect(refusalOf(outcome).code).toBe('PLAN_LIMIT_EXCEEDED');
    expect(refusalOf(outcome).details?.used).toBe(1000);
  });
});

describe('the remaining allowance', () => {
  it('UT-QTA-07 is the limit minus the used amount', () => {
    expect(remainingAllowance(1000, 999)).toBe(1);
  });

  it('UT-QTA-07 is zero exactly at the allowance', () => {
    expect(remainingAllowance(1000, 1000)).toBe(0);
  });

  it('UT-QTA-07 is negative when the period is over-consumed, and is not clamped', () => {
    expect(remainingAllowance(1000, 1005)).toBe(-5);
  });
});

describe('a read of a period that has been over-consumed', () => {
  it('UT-QTA-08 answers with a negative remainder rather than an error', async () => {
    const quota = service({ committedApiCall: 1005 });

    const allowance = await quota.periodAllowance(TENANT);

    expect(allowance).toEqual([
      { dimension: 'api_call', used: 1005, limit: 1000, remaining: -5 },
      { dimension: 'ai_token', used: 0, limit: 100000, remaining: 100000 },
    ]);
  });

  it('UT-QTA-08 answers for a tenant whose allowance is exactly spent', async () => {
    const quota = service({ committedApiCall: 1000 });

    const allowance = await quota.periodAllowance(TENANT);

    expect(allowance[0]).toEqual({
      dimension: 'api_call',
      used: 1000,
      limit: 1000,
      remaining: 0,
    });
  });
});

                                                                                                 
function facts(overrides: Partial<AdmissionFacts> = {}): AdmissionFacts {
  return {
    subscription: {
      planCode: 'free',
      status: 'active',
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
    },
    tenantStatus: 'active',
    plan: FREE,
    limits: { apiCall: FREE.apiCallLimit, aiToken: FREE.aiTokenLimit },
    catalogue: CATALOGUE,
    committed: { apiCall: 0, aiToken: 0, costNano: 0 },
    request: { kind: 'api_call' },
    outputTokenBudget: 4000,
    now: NOW,
    ...overrides,
  };
}

function refusalOf(outcome: ReturnType<typeof decideAdmission>): ServiceError {
  if (outcome.admitted) {
    throw new Error('The decision admitted the request, so there is no refusal.');
  }
  return outcome.error;
}

                                                                          
function service(
  options: {
    readonly committedApiCall?: number;
    readonly committedAiToken?: number;
    readonly costNano?: number;
    readonly outputTokenBudget?: number;
    readonly read?: string[];
    readonly tenantStatus?: string;
  } = {},
): QuotaService {
  const client = new DatabaseClient({
    url: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    maxConnections: 1,
    statementTimeoutMs: 1000,
  });

  jest.spyOn(client, 'query').mockImplementation((text: string) => {
    if (text.includes('FROM plan_changes')) {
      return Promise.resolve({ rows: [], rowCount: 0 });
    }

    if (text.includes('FROM plan_overage_prices')) {
      const rows = CATALOGUE.flatMap((plan) =>
        Object.entries(plan.overagePrices).map(([dimension, price]) => ({
          plan_code: plan.code,
          dimension,
          price_nano: price,
        })),
      );
      return Promise.resolve({ rows, rowCount: rows.length });
    }

    if (text.startsWith('SELECT code')) {
      return Promise.resolve({
        rows: CATALOGUE.map((plan) => ({
          code: plan.code,
          name: plan.name,
          monthly_api_call_limit: plan.apiCallLimit,
          monthly_ai_token_limit: plan.aiTokenLimit,
          monthly_cost_budget_nano: plan.costBudgetNano,
          api_call_price_nano: plan.prices.apiCall,
          input_token_price_nano: plan.prices.freshInputToken,
          cached_input_token_price_nano: plan.prices.cachedInputToken,
          output_token_price_nano: plan.prices.outputToken,
          pricing_version: plan.prices.version,
          overage_price_nano: null,
          is_active: plan.isActive,
        })),
        rowCount: CATALOGUE.length,
      });
    }

    return Promise.resolve({
      rows: [
        {
          plan_code: 'free',
          status: 'active',
          current_period_start: PERIOD_START,
          current_period_end: PERIOD_END,
        },
      ],
      rowCount: 1,
    });
  });

  const usage = {
    committedUsage: (_tenantId: string, dimension: string) => {
      options.read?.push(dimension);
      return Promise.resolve(
        dimension === 'api_call'
          ? { quantity: options.committedApiCall ?? 0, costNano: 0 }
          : { quantity: options.committedAiToken ?? 0, costNano: options.costNano ?? 0 },
      );
    },
  };

  return new QuotaService(
    usage,
    new ReadLayer(client),
    new PlanCatalogue(new ReadLayer(client)),
    { now: () => NOW },
    options.outputTokenBudget ?? 4000,
    { transaction: <T>(work: (tx: Transaction) => Promise<T>) => work(TRANSACTION) },
    { status: () => Promise.resolve(options.tenantStatus ?? 'active') },
  );
}

const TRANSACTION: Transaction = {
  query: () => Promise.resolve({ rows: [], rowCount: 0 }),
  transaction: <T>(work: (tx: Transaction) => Promise<T>) => work(TRANSACTION),
};
