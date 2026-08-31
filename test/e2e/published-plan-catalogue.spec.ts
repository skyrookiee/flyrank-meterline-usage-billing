import { publishedPlanCatalogue } from '../../src/release/release-gate';

   
                           
  
                                                                                             
                                                                                           
                                            
   

                                          
const MIGRATION = [
  "  ('free', 'Free', 1000, 100000, 500000000, 2000000, 300, 30, 1500, 'v1'),",
  "  ('pro', 'Pro', 50000, 5000000, 2000000000, 1000000, 300, 30, 1500, 'v1');",
].join('\n');

                                          
const CONTRACT = [
  '### 6.3 `GET /v1/plans`',
  '',
  '**Response `200 OK`**',
  '',
  '```json',
  '{',
  '  "plans": [',
  '    {',
  '      "code": "free",',
  '      "name": "Free",',
  '      "monthlyApiCallLimit": 1000,',
  '      "monthlyAiTokenLimit": 100000,',
  '      "monthlyCostBudgetNano": 500000000,',
  '      "pricing": { "version": "v1", "apiCallNano": 2000000, "freshInputTokenNano": 300, "cachedInputTokenNano": 30, "outputTokenNano": 1500 }',
  '    },',
  '    {',
  '      "code": "pro",',
  '      "name": "Pro",',
  '      "monthlyApiCallLimit": 50000,',
  '      "monthlyAiTokenLimit": 5000000,',
  '      "monthlyCostBudgetNano": 2000000000,',
  '      "pricing": { "version": "v1", "apiCallNano": 1000000, "freshInputTokenNano": 300, "cachedInputTokenNano": 30, "outputTokenNano": 1500 }',
  '    }',
  '  ]',
  '}',
  '```',
].join('\n');

describe('the published plan catalogue', () => {
  it('E2E-REL-22 passes when the published catalogue is the seeded one', () => {
    const catalogue = publishedPlanCatalogue({ migration: MIGRATION, contract: CONTRACT });

    console.log('the mismatches', catalogue.mismatches);

    expect(catalogue.plans).toBe(2);
    expect(catalogue.mismatches).toEqual([]);
  });

  it('E2E-REL-22 reports a published price that differs from the seeded one', () => {
    const wrong = CONTRACT.replace('"cachedInputTokenNano": 30', '"cachedInputTokenNano": 300');

    const catalogue = publishedPlanCatalogue({ migration: MIGRATION, contract: wrong });

    console.log('the mismatches', catalogue.mismatches);

    expect(catalogue.mismatches.join(' ')).toContain('cached');
    expect(catalogue.mismatches.join(' ')).toContain('300');
  });

  it('E2E-REL-22 reports a published allowance that differs from the seeded one', () => {
    const wrong = CONTRACT.replace('"monthlyApiCallLimit": 1000', '"monthlyApiCallLimit": 2000');

    const catalogue = publishedPlanCatalogue({ migration: MIGRATION, contract: wrong });

    console.log('the mismatches', catalogue.mismatches);

    expect(catalogue.mismatches.join(' ')).toContain('2000');
  });
});
