   
                                                
  
                                                                                     
                        
   

import { renderUsd } from '../../src/costing/cost-engine';
import { publishedCatalogue } from './costing-fixtures';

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
