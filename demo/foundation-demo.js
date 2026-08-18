   
                                         
  
                                                                                              
                                                                                           
                                                                                             
                                                                                              
                                                                   
  
                                                                                             
             
  
                                                              
  
                                                                                               
                                                           
   

'use strict';

const APP_ROOT = process.env.METERLINE_APP_ROOT ?? process.cwd();
const { DatabaseClient } = require(`${APP_ROOT}/dist/database/database-client`);
const { ReadLayer } = require(`${APP_ROOT}/dist/database/read-layer`);

const TENANTS = [
  { name: 'Demo demo-one', slug: 'demo-one' },
  { name: 'Demo demo-two', slug: 'demo-two' },
];
const PERIOD_START = '2026-01-01T00:00:00.000Z';
const PERIOD_END = '2026-02-01T00:00:00.000Z';
const QUANTITY = 11;
const COST_NANO = 22000000;
const IDEMPOTENCY_KEY = 'demo-key';

const PLAN_COLUMNS = [
  { name: 'code', kind: 'text' },
  { name: 'name', kind: 'text' },
  { name: 'monthly_api_call_limit', kind: 'integer' },
  { name: 'monthly_ai_token_limit', kind: 'integer' },
  { name: 'monthly_cost_budget_nano', kind: 'amount' },
  { name: 'api_call_price_nano', kind: 'integer' },
  { name: 'input_token_price_nano', kind: 'integer' },
  { name: 'cached_input_token_price_nano', kind: 'integer' },
  { name: 'output_token_price_nano', kind: 'integer' },
  { name: 'pricing_version', kind: 'text' },
];

const SUBSCRIPTION_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'plan_code', kind: 'text' },
  { name: 'status', kind: 'text' },
  { name: 'current_period_start', kind: 'timestamp' },
  { name: 'current_period_end', kind: 'timestamp' },
];

const EVENT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'idempotency_key', kind: 'text' },
  { name: 'quantity', kind: 'amount' },
  { name: 'cost_nano', kind: 'amount' },
  { name: 'pricing_version', kind: 'text' },
];

const ROLLUP_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'usage_dimension', kind: 'text' },
  { name: 'quantity', kind: 'amount' },
  { name: 'cost_nano', kind: 'amount' },
];

async function main() {
  const client = new DatabaseClient({
    url: process.env.DATABASE_URL,
    maxConnections: 2,
    statementTimeoutMs: 30000,
  });
  const reads = new ReadLayer(client);

  try {
    const tenants = [];
    for (const tenant of TENANTS) {
      await client.query(
        'INSERT INTO tenants (name, slug) VALUES ($1, $2) ON CONFLICT (slug) DO NOTHING',
        [tenant.name, tenant.slug],
      );
      const found = await client.query('SELECT id FROM tenants WHERE slug = $1', [tenant.slug]);
      tenants.push({ slug: tenant.slug, id: found.rows[0].id });
      report('tenant', `${tenant.slug} | ${found.rows[0].id}`);
    }

    const owner = tenants[0];
    const other = tenants[1];

    await client.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, current_period_start, current_period_end)
       VALUES ($1, 'free', $2, $3)
       ON CONFLICT (tenant_id) DO NOTHING`,
      [owner.id, PERIOD_START, PERIOD_END],
    );

    await client.query(
      `INSERT INTO usage_events
         (tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
          quantity, cost_nano, period_start, period_end, response_snapshot, provider, pricing_version)
       VALUES ($1, $2, $3, 'api_call', 'api_call', $4, $5, $6, $7, $8, 'stripe', 'v1')
       ON CONFLICT (tenant_id, idempotency_key) DO NOTHING`,
      [
        owner.id,
        IDEMPOTENCY_KEY,
        'demo-fingerprint',
        QUANTITY,
        COST_NANO,
        PERIOD_START,
        PERIOD_END,
        JSON.stringify({ status: 'ok' }),
      ],
    );

    await client.query(
      `INSERT INTO usage_rollups
         (tenant_id, period_start, period_end, usage_dimension, quantity, cost_nano)
       VALUES ($1, $2, $3, 'api_call', $4, $5)
       ON CONFLICT (tenant_id, period_start, usage_dimension) DO NOTHING`,
      [owner.id, PERIOD_START, PERIOD_END, QUANTITY, COST_NANO],
    );

    const plans = await reads.catalogue(PLAN_COLUMNS, (values) => ({
      code: values.code,
      name: values.name,
      limits: `${values.monthly_api_call_limit} | ${values.monthly_ai_token_limit}`,
      budget: values.monthly_cost_budget_nano,
      prices: [
        values.api_call_price_nano,
        values.input_token_price_nano,
        values.cached_input_token_price_nano,
        values.output_token_price_nano,
      ].join(' | '),
      pricingVersion: values.pricing_version,
    }));
    for (const plan of plans) {
      report(
        'catalogue',
        `${plan.code} | ${plan.name} | ${plan.limits} | ${plan.budget} | ${plan.prices} | ${plan.pricingVersion}`,
      );
    }

    const subscriptions = await reads.list(
      owner.id,
      'subscriptions',
      SUBSCRIPTION_COLUMNS,
      (v) => ({
        id: v.id,
        plan: v.plan_code,
        status: v.status,
      }),
    );
    for (const subscription of subscriptions) {
      report(
        'subscription',
        `${subscription.id} | ${owner.slug} | ${subscription.plan} | ${subscription.status}`,
      );
    }

    const events = await reads.list(owner.id, 'usage_events', EVENT_COLUMNS, (v) => ({
      id: v.id,
      key: v.idempotency_key,
      quantity: v.quantity,
      cost: v.cost_nano,
      pricingVersion: v.pricing_version,
    }));
    for (const event of events) {
      report(
        'usage_event',
        `${event.id} | ${owner.slug} | ${event.key} | ${event.quantity} | ${event.cost} | ${event.pricingVersion}`,
      );
    }

    const rollups = await reads.list(owner.id, 'usage_rollups', ROLLUP_COLUMNS, (v) => ({
      id: v.id,
      dimension: v.usage_dimension,
      quantity: v.quantity,
      cost: v.cost_nano,
    }));
    for (const rollup of rollups) {
      report(
        'usage_rollup',
        `${rollup.id} | ${owner.slug} | ${rollup.dimension} | ${rollup.quantity} | ${rollup.cost}`,
      );
    }

    const foreignEvents = await reads.list(other.id, 'usage_events', EVENT_COLUMNS, (v) => v.id);
    const foreignSubscriptions = await reads.list(
      other.id,
      'subscriptions',
      SUBSCRIPTION_COLUMNS,
      (v) => v.id,
    );
    const foreignRollups = await reads.list(other.id, 'usage_rollups', ROLLUP_COLUMNS, (v) => v.id);
    report('foreign_read', `usage_events | ${foreignEvents.length}`);
    report('foreign_read', `subscriptions | ${foreignSubscriptions.length}`);
    report('foreign_read', `usage_rollups | ${foreignRollups.length}`);

    const problems = [];
    if (plans.length !== 2) {
      problems.push(`the catalogue holds ${plans.length} plans, not 2`);
    }
    if (subscriptions.length !== 1) {
      problems.push(`the owner holds ${subscriptions.length} subscriptions, not 1`);
    }
    if (events.length !== 1) {
      problems.push(`the owner holds ${events.length} usage events, not 1`);
    }
    if (rollups.length !== 1) {
      problems.push(`the owner holds ${rollups.length} rollups, not 1`);
    }
    if (
      foreignEvents.length !== 0 ||
      foreignSubscriptions.length !== 0 ||
      foreignRollups.length !== 0
    ) {
      problems.push('the other tenant read a row that belongs to the owner');
    }
    if (problems.length > 0) {
      for (const problem of problems) {
        process.stderr.write(`- ${problem}\n`);
      }
      return 1;
    }
    return 0;
  } finally {
    await client.close().catch(() => undefined);
  }
}

                                                     
function report(label, value) {
  process.stdout.write(`${label} | ${value}\n`);
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  },
);
