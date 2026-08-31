import { canonicalPlanFigures } from '../../src/release/release-gate';

   
                              
  
                                                                                           
                                                                                              
                             
   

                                          
const MIGRATION = [
  'INSERT INTO plans (',
  '  code,',
  '  monthly_api_call_limit,',
  '  monthly_ai_token_limit,',
  '  monthly_cost_budget_nano,',
  '  api_call_price_nano,',
  '  input_token_price_nano,',
  '  cached_input_token_price_nano,',
  '  output_token_price_nano,',
  '  pricing_version',
  ')',
  'VALUES',
  "  ('free', 'Free', 1000, 100000, 500000000, 2000000, 300, 30, 1500, 'v1'),",
  "  ('pro', 'Pro', 50000, 5000000, 2000000000, 1000000, 300, 30, 1500, 'v1');",
].join('\n');

const TABLE = [
  '| Plan | API-call allowance | AI-token allowance | AI cost budget | Price per API call | Price per fresh input token | Price per cached input token | Price per output token | Pricing version |',
  '|---|---|---|---|---|---|---|---|---|',
  '| Free | 1,000 | 100,000 | 500,000,000 (0.50 USD) | 2,000,000 | 300 | 30 | 1,500 | v1 |',
  '| Pro | 50,000 | 5,000,000 | 2,000,000,000 (2.00 USD) | 1,000,000 | 300 | 30 | 1,500 | v1 |',
].join('\n');

describe('the canonical plan figures', () => {
  it('E2E-REL-21 passes when every copy is the seeded catalogue', () => {
    const figures = canonicalPlanFigures({
      migration: MIGRATION,
      documents: [
        { name: 'the conventions document', text: TABLE },
        { name: 'the readme', text: TABLE },
      ],
    });

    console.log('the mismatches', figures.mismatches);

    expect(figures.plans).toBe(2);
    expect(figures.mismatches).toEqual([]);
  });

  it('E2E-REL-21 reports a copy that states a different price', () => {
    const wrong = TABLE.replace('| 30 | 1,500 |', '| 300 | 1,500 |');

    const figures = canonicalPlanFigures({
      migration: MIGRATION,
      documents: [{ name: 'the readme', text: wrong }],
    });

    console.log('the mismatches', figures.mismatches);

    expect(figures.mismatches.join(' ')).toContain('the readme');
    expect(figures.mismatches.join(' ')).toContain('300');
  });

  it('E2E-REL-21 reports a copy that states a different allowance', () => {
    const wrong = TABLE.replace('| Free | 1,000 |', '| Free | 2,000 |');

    const figures = canonicalPlanFigures({
      migration: MIGRATION,
      documents: [{ name: 'the conventions document', text: wrong }],
    });

    console.log('the mismatches', figures.mismatches);

    expect(figures.mismatches.join(' ')).toContain('the conventions document');
  });
});
