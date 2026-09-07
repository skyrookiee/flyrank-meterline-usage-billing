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

const BREAKDOWN = [
  '### 7.1 `POST /v1/generate`',
  '',
  '```json',
  '{',
  '  "cost": {',
  '    "costNano": 667200,',
  '    "costUsd": "0.000667",',
  '    "breakdown": {',
  '      "freshInputTokens": 600, "freshInputNano": 180000,',
  '      "cachedInputTokens": 640, "cachedInputNano": 19200,',
  '      "outputTokens": 312, "outputNano": 468000,',
  '      "overageTokens": 0, "overageNano": 0',
  '    }',
  '  }',
  '}',
  '```',
].join('\n');

const TOTAL_BESIDE_A_BREAKDOWN = [
  '### 7.1 `POST /v1/generate`',
  '',
  '```json',
  '{',
  '  "totalCostNano": 667200,',
  '  "cost": {',
  '    "breakdown": { "freshInputNano": 180000 }',
  '  }',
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

  it('E2E-REL-58 passes the unit prices of a request breakdown', () => {
    const fields = moneyFields({ contract: BREAKDOWN });

    console.log('the mismatches', fields.mismatches);

    expect(fields.mismatches).toEqual([]);
    expect(fields.fields).toBe(5);
  });

  it('E2E-REL-58 still holds an amount beside a breakdown to the rule', () => {
    const fields = moneyFields({ contract: TOTAL_BESIDE_A_BREAKDOWN });

    console.log('the mismatches', fields.mismatches);

    expect(fields.mismatches.join(' ')).toContain('totalCostNano');
  });
});
