   
                                        
  
                                                                                      
                                                                                
   

import { FREE_PLAN, PERIOD_START, PERIOD_END } from './usage-schema-fixtures';
import {
  startSchemaFixture,
  stopSchemaFixture,
  migratedDatabase,
  refuses,
  planCodes,
  insertTenant,
  insertPlan,
  insertSubscription,
} from './usage-schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
});

describe('the plan', () => {
  it('refuses a plan without a positive allowance on both dimensions', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_a');
    const before = await planCodes(client);

    const calls = await refuses(
      client,
      'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      ['zero-calls', 'Zero', 0, 100000, 500000000, 2000000, 300, 30, 1500, 'v1'],
    );
    expect(calls.code).toBe('23514');
    expect(calls.constraint).toBe('plans_api_limit_positive');

    const tokens = await refuses(
      client,
      'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      ['zero-tokens', 'Zero', 1000, 0, 500000000, 2000000, 300, 30, 1500, 'v1'],
    );
    expect(tokens.code).toBe('23514');
    expect(tokens.constraint).toBe('plans_token_limit_positive');

    expect(await planCodes(client)).toEqual(before);
  });

  it('refuses a plan with a negative budget and a negative price', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_b');
    const before = await planCodes(client);

    const budget = await refuses(
      client,
      'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      ['bad-budget', 'Bad', 1000, 100000, -1, 2000000, 300, 30, 1500, 'v1'],
    );
    expect(budget.code).toBe('23514');
    expect(budget.constraint).toBe('plans_budget_non_negative');

    const price = await refuses(
      client,
      'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      ['bad-price', 'Bad', 1000, 100000, 500000000, -1, 300, 30, 1500, 'v1'],
    );
    expect(price.code).toBe('23514');
    expect(price.constraint).toBe('plans_prices_non_negative');

    expect(await planCodes(client)).toEqual(before);
  });

  it('refuses a cached price that is not below the fresh price', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_c');
    const before = await planCodes(client);

    const equal = await refuses(
      client,
      'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      ['cached-equal', 'Cached', 1000, 100000, 500000000, 2000000, 300, 300, 1500, 'v1'],
    );
    expect(equal.code).toBe('23514');
    expect(equal.constraint).toBe('plans_cached_cheaper_than_fresh');
    console.log('the refusal', equal.message);

    const dearer = await refuses(
      client,
      'INSERT INTO plans (code, name, monthly_api_call_limit, monthly_ai_token_limit, monthly_cost_budget_nano, api_call_price_nano, input_token_price_nano, cached_input_token_price_nano, output_token_price_nano, pricing_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      ['cached-dearer', 'Cached', 1000, 100000, 500000000, 2000000, 300, 301, 1500, 'v1'],
    );
    expect(dearer.constraint).toBe('plans_cached_cheaper_than_fresh');

    expect(await planCodes(client)).toEqual(before);
  });

  it('accepts a cached price exactly one nano-USD below the fresh price', async () => {
    const client = await migratedDatabase('meterline_it_sch_03_d');

    await insertPlan(client, { code: 'cached-one-below', cached_input_token_price_nano: 299 });

    const stored = await client.query(
      'SELECT cached_input_token_price_nano FROM plans WHERE code = $1',
      ['cached-one-below'],
    );
    expect(Number(stored.rows[0]?.['cached_input_token_price_nano'])).toBe(299);
  });
});

describe('the subscription', () => {
  it('gives a tenant exactly one subscription', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_a');

    const tenant = await insertTenant(client, 'acme');
    await insertSubscription(client, tenant);

    const second = await refuses(
      client,
      `INSERT INTO subscriptions (tenant_id, plan_code, current_period_start, current_period_end)
         VALUES ($1, $2, $3, $4)`,
      [tenant, FREE_PLAN.code, PERIOD_START, PERIOD_END],
    );
    expect(second.code).toBe('23505');

    const remaining = await client.query('SELECT count(*) AS total FROM subscriptions');
    expect(Number(remaining.rows[0]?.['total'])).toBe(1);
  });

  it('refuses a provider outside the integrated set and a backwards period', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_b');

    const tenant = await insertTenant(client, 'acme');

    const provider = await refuses(
      client,
      `INSERT INTO subscriptions (tenant_id, plan_code, provider, current_period_start, current_period_end)
         VALUES ($1, $2, $3, $4, $5)`,
      [tenant, FREE_PLAN.code, 'paypal', PERIOD_START, PERIOD_END],
    );
    expect(provider.code).toBe('23514');
    expect(provider.constraint).toBe('subscriptions_provider_valid');

    const period = await refuses(
      client,
      `INSERT INTO subscriptions (tenant_id, plan_code, current_period_start, current_period_end)
         VALUES ($1, $2, $3, $4)`,
      [tenant, FREE_PLAN.code, PERIOD_END, PERIOD_START],
    );
    expect(period.code).toBe('23514');
    expect(period.constraint).toBe('subscriptions_period_valid');

    const remaining = await client.query('SELECT count(*) AS total FROM subscriptions');
    expect(Number(remaining.rows[0]?.['total'])).toBe(0);
  });

  it('refuses a provider subscription identifier that another tenant already holds', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_c');

    const first = await insertTenant(client, 'acme');
    const second = await insertTenant(client, 'another');
    await insertSubscription(client, first, { provider_subscription_id: 'sub_123' });

    const refusal = await refuses(
      client,
      `INSERT INTO subscriptions (tenant_id, plan_code, provider_subscription_id, current_period_start, current_period_end)
         VALUES ($1, $2, $3, $4, $5)`,
      [second, FREE_PLAN.code, 'sub_123', PERIOD_START, PERIOD_END],
    );
    expect(refusal.code).toBe('23505');
    expect(refusal.constraint).toBe('subscriptions_provider_subscription_id_key');
  });

  it('accepts a subscription whose provider identifier is absent', async () => {
    const client = await migratedDatabase('meterline_it_sch_04_d');

    const first = await insertTenant(client, 'acme');
    const second = await insertTenant(client, 'another');
    await insertSubscription(client, first);
    await insertSubscription(client, second);

    const remaining = await client.query(
      'SELECT count(*) AS total FROM subscriptions WHERE provider_subscription_id IS NULL',
    );
    expect(Number(remaining.rows[0]?.['total'])).toBe(2);
  });
});
