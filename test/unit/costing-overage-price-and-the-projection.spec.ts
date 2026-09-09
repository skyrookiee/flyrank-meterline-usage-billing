   
                                                
  
                                                                                     
                        
   

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { costAiTokens } from '../../src/costing/cost-engine';
import { costApiCalls } from '../../src/costing/cost-engine';
import { InconsistentUsageDetail } from '../../src/costing/cost-engine';
import { NANO_USD_PER_USD } from '../../src/costing/cost-engine';
import { renderUsd } from '../../src/costing/cost-engine';
import {
  SOURCE_ROOT,
  FREE_PRICES,
  PRO_PRICES,
  FREE,
  PRO,
  DETAIL,
  seededCatalogue,
} from './costing-fixtures';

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
