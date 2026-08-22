import { join } from 'node:path';
import { SYSTEM_CLOCK } from '../../src/clock';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { RollupStore } from '../../src/jobs/rollup-store';
import { currentPeriodOf, UsageRollupJob } from '../../src/jobs/usage-rollup';
import { UsageLedger } from '../../src/metering/usage-ledger';
import { UsageReport } from '../../src/reporting/usage-report';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                             
  
                                                                                                
                                                                                                
                                                                                              
   

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

interface Row {
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
}

interface Stored {
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly computedAt: Date;
}

                                                                                              
interface TableCounts {
  readonly tenants: number;
  readonly users: number;
  readonly subscriptions: number;
  readonly plans: number;
  readonly usage_events: number;
  readonly usage_rollups: number;
  readonly job_runs: number;
  readonly alerts: number;
  readonly schema_migrations: number;
}

                                                                       
function without(row: Stored): Omit<Stored, 'computedAt'> {
  return { dimension: row.dimension, quantity: row.quantity, costNano: row.costNano };
}

   
                                             
  
                                                                                              
                                                                                                 
   
function toInstant(value: unknown): Date {
  return value instanceof Date ? value : new Date(String(value));
}

describe('the rollup', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let reads: ReadLayer;
  let ledger: UsageLedger;
  let report: UsageReport;
  let job: UsageRollupJob;
  let tenants = 0;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

    reads = new ReadLayer(application);
    ledger = new UsageLedger(application, reads, SYSTEM_CLOCK);
    report = new UsageReport(reads, ledger, new PlanCatalogue(reads));
    job = new UsageRollupJob(new RollupStore(application), ledger, (tenantId) =>
      currentPeriodOf(reads, tenantId),
    );
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-RPT-02 states the report, the rollup and the sum of the events as the same integers', async () => {
    const owner = await tenant('Rollup Equality');
    await events(owner, 'rollup-equality', [
      { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
      { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
      { dimension: 'ai_token', quantity: 1552, costNano: 667_200 },
    ]);

    await job.body();

    const body = await report.report(owner, {});
    const stored = await storedRows(owner);
    const summed = await summedRows(owner);

    expect(stored).toHaveLength(2);
    expect(stored.map(without)).toEqual([
      { dimension: 'api_call', quantity: 2, costNano: 4_000_000 },
      { dimension: 'ai_token', quantity: 1552, costNano: 667_200 },
    ]);

    expect(body.dimensions.apiCall.used).toBe(summed.apiCall.quantity);
    expect(body.dimensions.apiCall.costNano).toBe(summed.apiCall.costNano);
    expect(body.dimensions.aiToken.used).toBe(summed.aiToken.quantity);
    expect(body.dimensions.aiToken.costNano).toBe(summed.aiToken.costNano);
    expect(body.totalCostNano).toBe(summed.totalCostNano);

    expect(stored.find((row) => row.dimension === 'api_call')?.quantity).toBe(
      body.dimensions.apiCall.used,
    );
    expect(stored.find((row) => row.dimension === 'api_call')?.costNano).toBe(
      body.dimensions.apiCall.costNano,
    );
    expect(stored.find((row) => row.dimension === 'ai_token')?.quantity).toBe(
      body.dimensions.aiToken.used,
    );
    expect(stored.find((row) => row.dimension === 'ai_token')?.costNano).toBe(
      body.dimensions.aiToken.costNano,
    );

    const storedTotal = stored.reduce((sum, row) => sum + row.costNano, 0);
    expect(storedTotal).toBe(body.totalCostNano);
  });

  it('IT-RPT-02 leaves the report unchanged when a rollup row is removed', async () => {
    const owner = await tenant('Rollup View');
    await events(owner, 'rollup-view', [
      { dimension: 'api_call', quantity: 3, costNano: 6_000_000 },
    ]);

    await job.body();
    const before = await report.report(owner, {});
    await application.query('DELETE FROM usage_rollups WHERE tenant_id = $1', [owner]);

    const after = await report.report(owner, {});

    expect(after.totalCostNano).toBe(before.totalCostNano);
    expect(after.dimensions.apiCall.used).toBe(before.dimensions.apiCall.used);
    expect(await storedRows(owner)).toEqual([]);
  });

  it('IT-RPT-04 keeps a cost that is not a whole cent exact on both sides', async () => {
    const owner = await tenant('Rollup Exact');
    await events(owner, 'rollup-exact', [
      { dimension: 'ai_token', quantity: 7, costNano: 1_234_567 },
      { dimension: 'ai_token', quantity: 3, costNano: 987_654 },
    ]);

    await job.body();

    const body = await report.report(owner, {});
    const stored = await storedRows(owner);
    const summed = await summedRows(owner);

    expect(body.dimensions.aiToken.costNano).toBe(2_222_221);
    expect(stored[0]?.costNano).toBe(2_222_221);
    expect(summed.aiToken.costNano).toBe(2_222_221);
    expect(body.totalCostNano).toBe(2_222_221);
    expect(body.dimensions.aiToken.costUsd).toBe('0.002222');
  });

  it('IT-JOB-03 leaves one row per tenant, period and dimension, and updates it after new events', async () => {
    const owner = await tenant('Rollup Idempotent');
    await events(owner, 'rollup-idempotent', [
      { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
    ]);

    await job.body();
    const first = await storedRows(owner);

    await job.body();
    const second = await storedRows(owner);

    expect(second).toHaveLength(1);
    expect(second[0]?.quantity).toBe(first[0]?.quantity);
    expect(second[0]?.costNano).toBe(first[0]?.costNano);

    await events(owner, 'rollup-idempotent-later', [
      { dimension: 'api_call', quantity: 2, costNano: 4_000_000 },
    ]);
    await job.body();
    const third = await storedRows(owner);

    expect(third).toHaveLength(1);
    expect(third[0]?.quantity).toBe(3);
    expect(third[0]?.costNano).toBe(6_000_000);
  });

  it('IT-JOB-03 refreshes the moment of computation when it runs again', async () => {
    const owner = await tenant('Rollup Computed');
    await events(owner, 'rollup-computed', [
      { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
    ]);

    await job.body();
    const first = await storedRows(owner);
    await new Promise((resolve) => setTimeout(resolve, 10));

    await job.body();
    const second = await storedRows(owner);

    expect(second[0]?.computedAt.getTime()).toBeGreaterThan(first[0]?.computedAt.getTime() ?? 0);
  });

  it('IT-RPT-02 writes nothing but the rollup rows', async () => {
    const owner = await tenant('Rollup Only');
    await events(owner, 'rollup-only', [
      { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
    ]);

    const before = await counts();
    await job.body();
    const after = await counts();

    expect(after.usage_rollups).toBeGreaterThanOrEqual(before.usage_rollups);
    expect({ ...after, usage_rollups: 0 }).toEqual({ ...before, usage_rollups: 0 });
  });

  it('IT-RPT-02 writes no row for a dimension the tenant never used', async () => {
    const owner = await tenant('Rollup One Dimension');
    await events(owner, 'rollup-one-dimension', [
      { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
    ]);

    await job.body();

    const stored = await storedRows(owner);
    const body = await report.report(owner, {});

    expect(stored.map((row) => row.dimension)).toEqual(['api_call']);
    expect(body.dimensions.aiToken.used).toBe(0);
    expect(body.dimensions.aiToken.costNano).toBe(0);
  });

                                                                                                
  async function counts(): Promise<TableCounts> {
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

  async function storedRows(owner: string): Promise<Stored[]> {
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

                                                                                            
  async function summedRows(owner: string): Promise<{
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

  async function tenant(name: string): Promise<string> {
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

  async function events(owner: string, prefix: string, rows: readonly Row[]): Promise<void> {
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
});
