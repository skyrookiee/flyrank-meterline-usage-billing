   
                                                            
  
                                                                                          
                                                  
   

import { SYSTEM_CLOCK } from '../../src/clock';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { RollupStore } from '../../src/jobs/rollup-store';
import { currentPeriodOf } from '../../src/jobs/usage-rollup';
import { UsageRollupJob } from '../../src/jobs/usage-rollup';
import { TenantStateReader } from '../../src/identity/tenant-state';
import { UsageLedger } from '../../src/metering/usage-ledger';
import { UsageAdjustments } from '../../src/metering/usage-adjustments';
import { UsageReport } from '../../src/reporting/usage-report';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { MIGRATIONS, PERIOD_START, PERIOD_END, toInstant } from './usage-rollup-fixtures';
import type { Row, Stored, TableCounts } from './usage-rollup-fixtures';

export let database: TestDatabase;
export let application: DatabaseClient;
export let reads: ReadLayer;
export let ledger: UsageLedger;
export let report: UsageReport;
export let job: UsageRollupJob;
export let tenants = 0;

export async function startFixture(): Promise<void> {
  database = startTestDatabase();
  application = new DatabaseClient({
    url: database.url,
    maxConnections: 4,
    statementTimeoutMs: 30_000,
  });
  await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

  reads = new ReadLayer(application);
  ledger = new UsageLedger(application, reads, SYSTEM_CLOCK);
  const adjustments = new UsageAdjustments(application, reads);
  report = new UsageReport(
    reads,
    ledger,
    new PlanCatalogue(reads),
    new TenantStateReader(application, reads),
    adjustments,
  );
  job = new UsageRollupJob(
    new RollupStore(application),
    ledger,
    (tenantId) => currentPeriodOf(reads, tenantId),
    adjustments,
  );
}

export async function stopFixture(): Promise<void> {
  await application?.close().catch(() => undefined);
  database?.stop();
}

                                                                                              
export async function counts(): Promise<TableCounts> {
  const tables = [
    'tenants',
    'users',
    'subscriptions',
    'plans',
    'usage_events',
    'usage_rollups',
    'job_runs',
    'alerts',
    'schema_migrations',
  ] as const;

  const answer: Record<string, number> = {};
  for (const table of tables) {
    const rows = await application.query(`SELECT count(*) AS count FROM ${table}`);
    answer[table] = Number(rows.rows[0]?.['count']);
  }

  return {
    tenants: answer['tenants'] ?? 0,
    users: answer['users'] ?? 0,
    subscriptions: answer['subscriptions'] ?? 0,
    plans: answer['plans'] ?? 0,
    usage_events: answer['usage_events'] ?? 0,
    usage_rollups: answer['usage_rollups'] ?? 0,
    job_runs: answer['job_runs'] ?? 0,
    alerts: answer['alerts'] ?? 0,
    schema_migrations: answer['schema_migrations'] ?? 0,
  };
}

export async function storedRows(owner: string): Promise<Stored[]> {
  const answer = await application.query(
    `SELECT usage_dimension, quantity, cost_nano, computed_at
     FROM usage_rollups
     WHERE tenant_id = $1 AND period_start = $2
     ORDER BY usage_dimension`,
    [owner, PERIOD_START],
  );
  return answer.rows.map((row) => ({
    dimension: String(row['usage_dimension']),
    quantity: Number(row['quantity']),
    costNano: Number(row['cost_nano']),
    computedAt: toInstant(row['computed_at']),
  }));
}

                                                                                          
export async function summedRows(owner: string): Promise<{
  apiCall: { quantity: number; costNano: number };
  aiToken: { quantity: number; costNano: number };
  totalCostNano: number;
}> {
  const answer = await application.query(
    `SELECT usage_dimension, sum(quantity) AS quantity, sum(cost_nano) AS cost_nano
     FROM usage_events
     WHERE tenant_id = $1 AND period_start = $2
     GROUP BY usage_dimension`,
    [owner, PERIOD_START],
  );

  let apiCall = { quantity: 0, costNano: 0 };
  let aiToken = { quantity: 0, costNano: 0 };
  for (const row of answer.rows) {
    const totals = { quantity: Number(row['quantity']), costNano: Number(row['cost_nano']) };
    if (row['usage_dimension'] === 'api_call') {
      apiCall = totals;
    } else if (row['usage_dimension'] === 'ai_token') {
      aiToken = totals;
    }
  }

  return { apiCall, aiToken, totalCostNano: apiCall.costNano + aiToken.costNano };
}

export async function tenant(name: string): Promise<string> {
  tenants += 1;
  const created = await application.query(
    "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
    [name, `rollup-${tenants}-${Date.now()}`],
  );
  const id = created.rows[0]?.['id'];
  if (typeof id !== 'string') {
    throw new Error('the tenant was not created.');
  }
  await application.query(
    `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
     VALUES ($1, 'free', 'active', $2, $3)`,
    [id, PERIOD_START, PERIOD_END],
  );
  return id;
}

export async function events(owner: string, prefix: string, rows: readonly Row[]): Promise<void> {
  for (const [index, row] of rows.entries()) {
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, null, '"{}"'::jsonb, 'internal', 'v1', now())`,
      [
        owner,
        `${prefix}-${index}`,
        `fingerprint-${prefix}-${index}`,
        row.dimension,
        row.dimension,
        row.quantity,
        row.costNano,
        PERIOD_START,
        PERIOD_END,
      ],
    );
  }
}
