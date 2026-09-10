import { additionalCharges, additionalChargesOf } from '../../src/reporting/usage-report-terms';
import type { UsageAggregate } from '../../src/reporting/usage-report-types';
import type { PlanTerms } from '../../src/costing/plan-catalogue';
import { meteredCatalogue } from './costing-fixtures';

   
                                                    
  
                                                                                 
                                                                                        
                                                                  
   
describe('the price of the units beyond the allowance', () => {
  const totals = (apiCall: number, aiToken: number): UsageAggregate => ({
    apiCall: { used: apiCall, costNano: 0 },
    aiToken: { used: aiToken, costNano: 0 },
    totalCostNano: 0,
  });

  it('UT-CST-09 reads a price for each dimension of a plan', async () => {
    const catalogue = await meteredCatalogue();
    const pro = catalogue.find((plan) => plan.code === 'pro');

    console.log('the overage prices', pro?.overagePrices);

    expect(pro?.overagePrices).toEqual({ api_call: 3000000, ai_token: 2000 });
  });

  it('UT-CST-09 charges the units of each dimension at its own price', async () => {
    const catalogue = await meteredCatalogue();
    const pro = catalogue.find((plan) => plan.code === 'pro') as PlanTerms;

    const beyond = totals(pro.apiCallLimit + 10, pro.aiTokenLimit + 100);

    console.log('the additional charges', additionalCharges(beyond, pro));

    expect(additionalChargesOf(beyond, pro, 'api_call')).toBe(10 * 3000000);
    expect(additionalChargesOf(beyond, pro, 'ai_token')).toBe(100 * 2000);
    expect(additionalCharges(beyond, pro)).toBe(10 * 3000000 + 100 * 2000);
  });

  it('UT-CST-09 charges nothing for a plan that prices no dimension', async () => {
    const catalogue = await meteredCatalogue();
    const free = catalogue.find((plan) => plan.code === 'free') as PlanTerms;

    const beyond = totals(free.apiCallLimit + 10, free.aiTokenLimit + 100);

    expect(free.overagePrices).toEqual({});
    expect(additionalCharges(beyond, free)).toBe(0);
  });

  it('UT-CST-09 charges nothing for the units inside the allowance', async () => {
    const catalogue = await meteredCatalogue();
    const pro = catalogue.find((plan) => plan.code === 'pro') as PlanTerms;

    const inside = totals(pro.apiCallLimit, pro.aiTokenLimit);

    expect(additionalCharges(inside, pro)).toBe(0);
  });
});
