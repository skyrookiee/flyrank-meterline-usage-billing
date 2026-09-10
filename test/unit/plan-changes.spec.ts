import type { PlanTerms } from '../../src/costing/plan-catalogue';
import type { PlanChange } from '../../src/quota/plan-changes';
import { splitAllowance } from '../../src/quota/plan-changes';

   
                                          
  
                                                                                             
                                                                                          
                                                                                           
                                        
   

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-10-31T00:00:00.000Z');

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
  ...FREE,
  code: 'pro',
  name: 'Pro',
  apiCallLimit: 50000,
  aiTokenLimit: 5000000,
};

const PLANS = [FREE, PRO];

                                                               
const MIDDLE = new Date('2026-10-16T00:00:00.000Z');

                                                                                
function allowance(
  changes: readonly PlanChange[],
  dimension: 'api_call' | 'ai_token' = 'api_call',
): number {
  return splitAllowance({
    changes,
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    plans: PLANS,
    planCode: 'pro',
    dimension,
  });
}

describe('the allowance of a period that carries a plan change', () => {
  it('UT-SUB-11 is the plan whole allowance when the period carries no change', () => {
    expect(allowance([])).toBe(50000);
    expect(allowance([], 'ai_token')).toBe(5000000);
  });

  it('UT-SUB-11 is split in proportion to the time each plan held', () => {
    const change: PlanChange = {
      planFrom: 'free',
      planTo: 'pro',
      effectiveAt: MIDDLE,
    };

    console.log('the allowance of a period split in the middle', allowance([change]));

                                                         
    expect(allowance([change])).toBe(25500);
                                                          
    expect(allowance([change], 'ai_token')).toBe(2550000);
  });

  it('UT-SUB-11 is the whole allowance when the change is on the first instant', () => {
    const change: PlanChange = {
      planFrom: 'free',
      planTo: 'pro',
      effectiveAt: PERIOD_START,
    };

    expect(allowance([change])).toBe(50000);
  });

  it('UT-SUB-11 is the whole old allowance when the change is on the last instant', () => {
    const change: PlanChange = {
      planFrom: 'free',
      planTo: 'pro',
      effectiveAt: PERIOD_END,
    };

    expect(allowance([change])).toBe(1000);
  });

  it('UT-SUB-11 splits the period once for every change it carries', () => {
    const first: PlanChange = {
      planFrom: 'free',
      planTo: 'pro',
      effectiveAt: new Date('2026-10-11T00:00:00.000Z'),
    };
    const second: PlanChange = {
      planFrom: 'pro',
      planTo: 'free',
      effectiveAt: new Date('2026-10-21T00:00:00.000Z'),
    };

    console.log('the allowance of a period with two changes', allowance([first, second]));

                                                                                          
                                    
    expect(allowance([first, second])).toBe(
      Math.round((1000 * 10) / 30) + Math.round((50000 * 10) / 30) + Math.round((1000 * 10) / 30),
    );
  });
});
