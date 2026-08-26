import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { ReadLayer } from '../../src/database/read-layer';
import {
  costAiTokens,
  costApiCalls,
  InconsistentUsageDetail,
  NANO_USD_PER_USD,
  renderUsd,
} from '../../src/costing/cost-engine';
import type { AiTokenDetail } from '../../src/costing/cost-engine';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import type { PlanTerms, PriceSet, PublishedPlan } from '../../src/costing/plan-catalogue';

   
                                      
  
                                                                                           
                                                                                       
   

const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

                                                          
const FREE_PRICES: PriceSet = {
  apiCall: 2000000,
  freshInputToken: 300,
  cachedInputToken: 30,
  outputToken: 1500,
  version: 'v1',
};

                                                         
const PRO_PRICES: PriceSet = {
  apiCall: 1000000,
  freshInputToken: 300,
  cachedInputToken: 30,
  outputToken: 1500,
  version: 'v1',
};

                             
const FREE: PlanTerms = {
  code: 'free',
  name: 'Free',
  apiCallLimit: 1000,
  aiTokenLimit: 100000,
  costBudgetNano: 500000000,
  prices: FREE_PRICES,
  overagePriceNano: null,
  isActive: true,
};

                            
const PRO: PlanTerms = {
  code: 'pro',
  name: 'Pro',
  apiCallLimit: 50000,
  aiTokenLimit: 5000000,
  costBudgetNano: 2000000000,
  prices: PRO_PRICES,
  overagePriceNano: null,
  isActive: true,
};

                                                                                                    
const DETAIL: AiTokenDetail = {
  inputTokens: 1240,
  cachedInputTokens: 640,
  outputTokens: 312,
  reasoningTokens: 118,
};

describe('the overage price and the projection', () => {
  it('UT-CST-09 charges the units beyond the allowance at the overage price', () => {
    const inside = costApiCalls(1, FREE_PRICES);
    const beyond = costApiCalls(1, FREE_PRICES, { price: 5000000, covered: 0 });
    const straddling = costApiCalls(3, FREE_PRICES, { price: 5000000, covered: 1 });

    console.log('a call inside, beyond and across the boundary', {
      inside: inside.costNano,
      beyond: beyond.costNano,
      straddling: straddling.costNano,
    });

    expect(inside.costNano).toBe(2000000);
    expect(beyond.costNano).toBe(5000000);
                                                                
    expect(straddling.costNano).toBe(2000000 + 2 * 5000000);
  });

  it('UT-CST-09 charges the tokens beyond the allowance at the overage price', () => {
    const inside = costAiTokens(DETAIL, FREE_PRICES);
    const beyond = costAiTokens(DETAIL, FREE_PRICES, { price: 1000, covered: 0 });

    console.log('a completion inside and beyond the allowance', {
      inside: inside.costNano,
      beyond: beyond.costNano,
      beyondTokens: beyond.breakdown.overageTokens,
    });

    expect(inside.costNano).toBe(667200);
    expect(inside.breakdown.overageTokens).toBe(0);
    expect(inside.breakdown.overageNano).toBe(0);

    expect(beyond.breakdown.overageTokens).toBe(1552);
    expect(beyond.breakdown.overageNano).toBe(1552000);
    expect(beyond.costNano).toBe(1552000);
  });

  it('UT-CST-09 splits a completion across the boundary in the order the tokens were consumed', () => {
                                                                       
    const split = costAiTokens(DETAIL, FREE_PRICES, { price: 1000, covered: 600 });

    console.log('a completion across the boundary', split);

    expect(split.breakdown.freshInputNano).toBe(600 * 300);
    expect(split.breakdown.cachedInputNano).toBe(0);
    expect(split.breakdown.outputNano).toBe(0);
    expect(split.breakdown.overageTokens).toBe(640 + 312);
    expect(split.breakdown.overageNano).toBe(952 * 1000);
    expect(split.costNano).toBe(180000 + 952000);
  });
});

describe('the money unit', () => {
  it('UT-CST-01 is a whole number of nano-USD, and one US dollar is a thousand million of them', () => {
    expect(NANO_USD_PER_USD).toBe(1000000000);
    expect(Number.isSafeInteger(NANO_USD_PER_USD)).toBe(true);
  });

  it('UT-CST-01 keeps a cost below one cent exact across the one-cent line', () => {
    const below = costAiTokens(DETAIL, FREE_PRICES);
    expect(below.costNano).toBe(667200);
    expect(below.costNano).toBeLessThan(NANO_USD_PER_USD / 100);

    let total = 0;
    for (let index = 0; index < 15; index += 1) {
      total += below.costNano;
    }

    expect(total).toBe(10008000);
    expect(renderUsd(total)).toBe('0.010008');
  });
});

describe('the plan catalogue', () => {
  it('UT-CST-02 resolves the seeded catalogue into exactly the published terms', async () => {
    const catalogue = await seededCatalogue();

    expect(catalogue).toEqual([FREE, PRO]);
  });

  it('UT-CST-02 reads the catalogue in a stable order, by code', async () => {
    const catalogue = await seededCatalogue();

    expect(catalogue.map((plan) => plan.code)).toEqual(['free', 'pro']);
  });

  it('UT-CST-02 carries a cached price strictly below the fresh price', async () => {
    const catalogue = await seededCatalogue();

    for (const plan of catalogue) {
      expect(plan.prices.cachedInputToken).toBeLessThan(plan.prices.freshInputToken);
    }
  });
});

describe('the cost of an API call', () => {
  it("UT-CST-03 is the number of calls multiplied by the plan's per-call price", () => {
    expect(costApiCalls(1, FREE_PRICES).costNano).toBe(2000000);
    expect(costApiCalls(999, FREE_PRICES).costNano).toBe(1998000000);
    expect(costApiCalls(1001, FREE_PRICES).costNano).toBe(2002000000);
  });

  it('UT-CST-03 is exactly zero when the plan charges nothing for a call', () => {
    expect(costApiCalls(5, { ...FREE_PRICES, apiCall: 0 }).costNano).toBe(0);
  });
});

describe('the cost of an AI request', () => {
  it('UT-CST-04 prices each category at its own rate', () => {
    const cost = costAiTokens(DETAIL, FREE_PRICES);

    expect(cost.breakdown.freshInputTokens).toBe(600);
    expect(cost.breakdown.freshInputNano).toBe(180000);
    expect(cost.breakdown.cachedInputTokens).toBe(640);
    expect(cost.breakdown.cachedInputNano).toBe(19200);
    expect(cost.breakdown.outputTokens).toBe(312);
    expect(cost.breakdown.outputNano).toBe(468000);
    expect(cost.costNano).toBe(667200);
  });

  it('UT-CST-04 derives the fresh count rather than accepting it', () => {
    const cost = costAiTokens(DETAIL, FREE_PRICES);

    expect(cost.breakdown.freshInputTokens).toBe(DETAIL.inputTokens - DETAIL.cachedInputTokens);
  });

  it('UT-CST-04 costs a detail with no reasoning count exactly the same as one with reasoning tokens', () => {
    const withoutReasoning = costAiTokens(
      {
        inputTokens: DETAIL.inputTokens,
        cachedInputTokens: DETAIL.cachedInputTokens,
        outputTokens: DETAIL.outputTokens,
      },
      FREE_PRICES,
    );

    expect(withoutReasoning.costNano).toBe(costAiTokens(DETAIL, FREE_PRICES).costNano);
  });

  it('UT-CST-05 prices the reasoning count once, and adding it again costs more', () => {
    const correct = costAiTokens(DETAIL, FREE_PRICES);
    const wrong = {
      costNano: correct.costNano + DETAIL.reasoningTokens! * FREE_PRICES.outputToken,
    };

    expect(correct.costNano).toBe(667200);
    expect(wrong.costNano).toBe(844200);
    expect(wrong.costNano).toBeGreaterThan(correct.costNano);
  });

  it('UT-CST-05 refuses a detail whose reasoning count exceeds its output count', () => {
    expect(() => costAiTokens({ ...DETAIL, outputTokens: 100 }, FREE_PRICES)).toThrow(
      InconsistentUsageDetail,
    );
  });
});

describe('the cost path', () => {
  it('UT-CST-06 holds every value as an integer', () => {
    const cost = costAiTokens(DETAIL, FREE_PRICES);

    for (const value of [
      cost.costNano,
      cost.breakdown.freshInputTokens,
      cost.breakdown.freshInputNano,
      cost.breakdown.cachedInputTokens,
      cost.breakdown.cachedInputNano,
      cost.breakdown.outputTokens,
      cost.breakdown.outputNano,
    ]) {
      expect(Number.isSafeInteger(value)).toBe(true);
    }
  });

  it('UT-CST-06 produces exact products for awkward quantities', () => {
    for (const calls of [1, 7, 999, 1001, 4999999]) {
      expect(costApiCalls(calls, FREE_PRICES).costNano).toBe(calls * 2000000);
    }
  });

  it('UT-CST-06 contains no floating-point literal and no float-producing operation', () => {
    const source = readFileSync(join(SOURCE_ROOT, 'costing', 'cost-engine.ts'), 'utf8');
                                                                                                
                                                                        
    const code = source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .replace(/'[^']*'/g, "''")
      .replace(/"[^"]*"/g, '""')
      .replace(/`[^`]*`/g, '``');

    expect(code).not.toMatch(/\d\.\d/);
    expect(code).not.toMatch(/\/[^*/]/);
    expect(code).not.toMatch(/Math\.(round|floor|ceil|pow|sqrt)\b/);
    expect(code).not.toMatch(/parseFloat|toFixed/);
  });

  it('UT-CST-07 recomputes the same cost from the same detail and the same version', () => {
    const first = costAiTokens(DETAIL, FREE_PRICES);
    const second = costAiTokens(DETAIL, FREE_PRICES);

    expect(second.costNano).toBe(first.costNano);
    expect(first.pricingVersion).toBe('v1');
    expect(second.pricingVersion).toBe('v1');
  });

  it('UT-CST-07 costs the same detail differently under two plans', () => {
    expect(costApiCalls(1, FREE_PRICES).costNano).toBe(2000000);
    expect(costApiCalls(1, PRO_PRICES).costNano).toBe(1000000);
  });

  it('UT-CST-07 carries the pricing version with every cost', () => {
    expect(costApiCalls(1, FREE_PRICES).pricingVersion).toBe('v1');
    expect(costAiTokens(DETAIL, FREE_PRICES).pricingVersion).toBe('v1');
  });
});

describe('the refusal of an inconsistent detail', () => {
  it('UT-CST-04 refuses a detail whose cached count exceeds its input count', () => {
    expect(() => costAiTokens({ ...DETAIL, cachedInputTokens: 2000 }, FREE_PRICES)).toThrow(
      InconsistentUsageDetail,
    );
  });

  it('UT-CST-04 refuses a detail that carries a negative quantity', () => {
    expect(() => costAiTokens({ ...DETAIL, outputTokens: -1 }, FREE_PRICES)).toThrow(
      InconsistentUsageDetail,
    );
  });

  it('UT-CST-04 discloses no price and no tenant in the refusal', () => {
    let message = '';
    try {
      costAiTokens({ ...DETAIL, cachedInputTokens: 2000 }, FREE_PRICES);
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).not.toContain('300');
    expect(message).not.toContain('1500');
    expect(message).not.toContain('tenant');
  });
});

describe('the dollar string', () => {
  it('UT-CST-01 renders exactly six decimal places', () => {
    expect(renderUsd(2000000)).toBe('0.002000');
    expect(renderUsd(667200)).toBe('0.000667');
    expect(renderUsd(499332800)).toBe('0.499333');
    expect(renderUsd(82667200)).toBe('0.082667');
    expect(renderUsd(500000000)).toBe('0.500000');
    expect(renderUsd(2000000000)).toBe('2.000000');
    expect(renderUsd(0)).toBe('0.000000');
  });

  it('UT-CST-01 rounds half-up to the nearest thousand nano-USD', () => {
    expect(renderUsd(1499)).toBe('0.000001');
    expect(renderUsd(1500)).toBe('0.000002');
    expect(renderUsd(1499)).not.toBe(renderUsd(1500));
  });

  it('UT-CST-01 carries the sign of an amount that is below zero', () => {
    expect(renderUsd(-100_000_000)).toBe('-0.100000');
    expect(renderUsd(-500)).toBe('-0.000001');
    expect(renderUsd(-1_500)).toBe('-0.000002');
  });
});

describe('the published catalogue', () => {
  it('UT-SUB-07 publishes the seeded plans with their money as an integer and a decimal string', async () => {
    const published = await publishedCatalogue();

    expect(published).toEqual([
      {
        code: 'free',
        name: 'Free',
        monthlyApiCallLimit: 1000,
        monthlyAiTokenLimit: 100000,
        monthlyCostBudgetNano: 500000000,
        monthlyCostBudgetUsd: '0.500000',
        pricing: {
          version: 'v1',
          apiCallNano: 2000000,
          freshInputTokenNano: 300,
          cachedInputTokenNano: 30,
          outputTokenNano: 1500,
        },
      },
      {
        code: 'pro',
        name: 'Pro',
        monthlyApiCallLimit: 50000,
        monthlyAiTokenLimit: 5000000,
        monthlyCostBudgetNano: 2000000000,
        monthlyCostBudgetUsd: '2.000000',
        pricing: {
          version: 'v1',
          apiCallNano: 1000000,
          freshInputTokenNano: 300,
          cachedInputTokenNano: 30,
          outputTokenNano: 1500,
        },
      },
    ]);
  });

  it('UT-SUB-07 publishes no plan that is not offered', async () => {
    const published = await publishedCatalogue([
      {
        code: 'retired',
        name: 'Retired',
        monthly_api_call_limit: 10,
        monthly_ai_token_limit: 100,
        monthly_cost_budget_nano: 1,
        api_call_price_nano: 1,
        input_token_price_nano: 2,
        cached_input_token_price_nano: 1,
        output_token_price_nano: 3,
        pricing_version: 'v1',
        overage_price_nano: null,
        is_active: false,
      },
    ]);

    expect(published.map((plan) => plan.code)).toEqual(['free', 'pro']);
  });

  it('UT-SUB-07 publishes the plans in a fixed order', async () => {
    const published = await publishedCatalogue([
      {
        code: 'aardvark',
        name: 'Aardvark',
        monthly_api_call_limit: 10,
        monthly_ai_token_limit: 100,
        monthly_cost_budget_nano: 1,
        api_call_price_nano: 1,
        input_token_price_nano: 2,
        cached_input_token_price_nano: 1,
        output_token_price_nano: 3,
        pricing_version: 'v1',
        overage_price_nano: null,
        is_active: true,
      },
    ]);

    expect(published.map((plan) => plan.code)).toEqual(['aardvark', 'free', 'pro']);
  });
});

const SEEDED_ROWS: readonly Record<string, unknown>[] = [
  {
    code: 'free',
    name: 'Free',
    monthly_api_call_limit: 1000,
    monthly_ai_token_limit: 100000,
    monthly_cost_budget_nano: 500000000,
    api_call_price_nano: 2000000,
    input_token_price_nano: 300,
    cached_input_token_price_nano: 30,
    output_token_price_nano: 1500,
    pricing_version: 'v1',
    overage_price_nano: null,
    is_active: true,
  },
  {
    code: 'pro',
    name: 'Pro',
    monthly_api_call_limit: 50000,
    monthly_ai_token_limit: 5000000,
    monthly_cost_budget_nano: 2000000000,
    api_call_price_nano: 1000000,
    input_token_price_nano: 300,
    cached_input_token_price_nano: 30,
    output_token_price_nano: 1500,
    pricing_version: 'v1',
    overage_price_nano: null,
    is_active: true,
  },
];

async function seededCatalogue(): Promise<PlanTerms[]> {
  const client = catalogueOver(SEEDED_ROWS);

  return new PlanCatalogue(new ReadLayer(client)).all();
}

async function publishedCatalogue(
  extra: readonly Record<string, unknown>[] = [],
): Promise<PublishedPlan[]> {
  const client = catalogueOver([...extra, ...SEEDED_ROWS]);

  return new PlanCatalogue(new ReadLayer(client)).published();
}

                                                                             
function catalogueOver(rows: readonly Record<string, unknown>[]): DatabaseClient {
  const client = new DatabaseClient({
    url: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    maxConnections: 1,
    statementTimeoutMs: 1000,
  });

  jest.spyOn(client, 'query').mockImplementation(() =>
    Promise.resolve({
      rows: [...rows],
      rowCount: rows.length,
    }),
  );

  return client;
}
