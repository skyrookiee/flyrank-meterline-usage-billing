import { moneyFields } from '../../src/release/release-gate';

   
                                                  
  
                                                                                         
                                                                                           
   

const CONTRACT = [
  '### 4.1 `POST /v1/auth/register`',
  '',
  '```json',
  '{',
  '  "totalCostNano": 2000000,',
  '  "totalCostUsd": "0.002000"',
  '}',
  '```',
].join('\n');

const CONTRACT_WITHOUT_TWIN = [
  '### 4.1 `POST /v1/auth/register`',
  '',
  '```json',
  '{',
  '  "totalCostNano": 2000000',
  '}',
  '```',
].join('\n');

const PRICING = [
  '### 4.2 `GET /v1/plans`',
  '',
  '```json',
  '{',
  '  "plans": [',
  '    {',
  '      "pricing": { "version": "v1", "apiCallNano": 2000000, "freshInputTokenNano": 300 }',
  '    }',
  '  ]',
  '}',
  '```',
].join('\n');

describe("the contract's money fields", () => {
  it('E2E-REL-54 passes when every count has its rendered decimal beside it', () => {
    const fields = moneyFields({ contract: CONTRACT });

    console.log('the mismatches', fields.mismatches);

    expect(fields.mismatches).toEqual([]);
    expect(fields.fields).toBe(1);
  });

  it('E2E-REL-54 names a count that has no rendered decimal beside it', () => {
    const fields = moneyFields({ contract: CONTRACT_WITHOUT_TWIN });

    console.log('the mismatches', fields.mismatches);

    expect(fields.mismatches.join(' ')).toContain('totalCostNano');
  });

  it('E2E-REL-54 passes a unit price, which is published as a count alone', () => {
    const fields = moneyFields({ contract: PRICING });

    console.log('the mismatches', fields.mismatches);

    expect(fields.mismatches).toEqual([]);
    expect(fields.fields).toBe(2);
  });
});
