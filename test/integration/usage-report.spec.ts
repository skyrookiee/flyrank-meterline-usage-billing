import { join } from 'node:path';
import { SYSTEM_CLOCK } from '../../src/clock';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { TenantStateReader } from '../../src/identity/tenant-state';
import { UsageLedger } from '../../src/metering/usage-ledger';
import { UsageAdjustments } from '../../src/metering/usage-adjustments';
import { UsageReport } from '../../src/reporting/usage-report';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                   
  
                                                                                             
                                                                                               
                                             
   

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');
const EARLIER_START = new Date('2026-09-01T00:00:00.000Z');
const EARLIER_END = new Date('2026-10-01T00:00:00.000Z');

interface Row {
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
}

describe('the usage report', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let reads: ReadLayer;
  let report: UsageReport;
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
    report = new UsageReport(
      reads,
      new UsageLedger(application, reads, SYSTEM_CLOCK),
      new PlanCatalogue(reads),
      new TenantStateReader(application, reads),
      new UsageAdjustments(application, reads),
    );
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-RPT-01 states the exact sum of the committed rows', async () => {
    const owner = await tenant('Report One');
    await events(owner, 'report-one', PERIOD_START, PERIOD_END, [
      { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
      { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
      { dimension: 'ai_token', quantity: 1552, costNano: 667_200 },
    ]);

    const body = await report.report(owner, {});

    expect(body.period.start).toBe('2026-10-01T00:00:00.000Z');
    expect(body.period.end).toBe('2026-11-01T00:00:00.000Z');
    expect(body.plan.code).toBe('free');
    expect(body.plan.name).toBe('Free');

    expect(body.dimensions.apiCall.used).toBe(2);
    expect(body.dimensions.apiCall.limit).toBe(1000);
    expect(body.dimensions.apiCall.remaining).toBe(998);
    expect(body.dimensions.apiCall.costNano).toBe(4_000_000);
    expect(body.dimensions.apiCall.costUsd).toBe('0.004000');

    expect(body.dimensions.aiToken.used).toBe(1552);
    expect(body.dimensions.aiToken.limit).toBe(100_000);
    expect(body.dimensions.aiToken.remaining).toBe(98_448);
    expect(body.dimensions.aiToken.costNano).toBe(667_200);
    expect(body.dimensions.aiToken.costUsd).toBe('0.000667');

    expect(body.totalCostNano).toBe(4_667_200);
    expect(body.totalCostUsd).toBe('0.004667');

    expect(body.aiCostBudget.limitNano).toBe(500_000_000);
    expect(body.aiCostBudget.usedNano).toBe(667_200);
    expect(body.aiCostBudget.remainingNano).toBe(499_332_800);
    expect(body.aiCostBudget.remainingUsd).toBe('0.499333');
  });

  it('IT-RPT-01 leaves the store exactly as it found it', async () => {
    const owner = await tenant('Report Quiet');
    await events(owner, 'report-quiet', PERIOD_START, PERIOD_END, [
      { dimension: 'api_call', quantity: 3, costNano: 6_000_000 },
    ]);

    const before = await counts();
    await report.report(owner, {});
    const after = await counts();

    expect(after).toEqual(before);
  });

  it("IT-RPT-01 keeps one tenant's usage out of another tenant's report", async () => {
    const first = await tenant('Report First');
    const second = await tenant('Report Second');
    await events(first, 'report-first', PERIOD_START, PERIOD_END, [
      { dimension: 'api_call', quantity: 5, costNano: 10_000_000 },
    ]);
    await events(second, 'report-second', PERIOD_START, PERIOD_END, [
      { dimension: 'api_call', quantity: 7, costNano: 14_000_000 },
      { dimension: 'ai_token', quantity: 100, costNano: 30_000 },
    ]);

    const firstBody = await report.report(first, {});
    const secondBody = await report.report(second, {});

    expect(firstBody.dimensions.apiCall.used).toBe(5);
    expect(firstBody.dimensions.apiCall.costNano).toBe(10_000_000);
    expect(firstBody.totalCostNano).toBe(10_000_000);

    expect(secondBody.dimensions.apiCall.used).toBe(7);
    expect(secondBody.dimensions.aiToken.used).toBe(100);
    expect(secondBody.totalCostNano).toBe(14_030_000);
  });

  it('IT-RPT-03 reads zeroes for a period with no usage', async () => {
    const owner = await tenant('Report Empty');

    const body = await report.report(owner, {});

    expect(body.dimensions.apiCall.used).toBe(0);
    expect(body.dimensions.apiCall.limit).toBe(1000);
    expect(body.dimensions.apiCall.remaining).toBe(1000);
    expect(body.dimensions.apiCall.costNano).toBe(0);
    expect(body.dimensions.aiToken.used).toBe(0);
    expect(body.dimensions.aiToken.limit).toBe(100_000);
    expect(body.dimensions.aiToken.remaining).toBe(100_000);
    expect(body.totalCostNano).toBe(0);
    expect(body.aiCostBudget.usedNano).toBe(0);
    expect(body.aiCostBudget.remainingNano).toBe(500_000_000);
  });

  it('IT-RPT-03 reads an earlier period as itself', async () => {
    const owner = await tenant('Report Earlier');
    await events(owner, 'report-earlier', EARLIER_START, EARLIER_END, [
      { dimension: 'api_call', quantity: 4, costNano: 8_000_000 },
    ]);
    await events(owner, 'report-current', PERIOD_START, PERIOD_END, [
      { dimension: 'api_call', quantity: 9, costNano: 18_000_000 },
    ]);

    const earlier = await report.report(owner, { period: '2026-09-01T00:00:00.000Z' });
    const current = await report.report(owner, {});

    expect(earlier.period.start).toBe('2026-09-01T00:00:00.000Z');
    expect(earlier.period.end).toBe('2026-10-01T00:00:00.000Z');
    expect(earlier.dimensions.apiCall.used).toBe(4);
    expect(earlier.totalCostNano).toBe(8_000_000);

    expect(current.dimensions.apiCall.used).toBe(9);
    expect(current.totalCostNano).toBe(18_000_000);
  });

  it('IT-RPT-03 refuses a period the tenant does not hold, and tells it apart from a bad one', async () => {
    const owner = await tenant('Report Unknown');

    await expect(
      report.report(owner, { period: '2026-07-01T00:00:00.000Z' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(report.report(owner, { period: 'last month' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });

  it('IT-RPT-03 publishes a negative remaining rather than refusing the tenant', async () => {
    const owner = await tenant('Report Over');
    await events(owner, 'report-over', PERIOD_START, PERIOD_END, [
      { dimension: 'api_call', quantity: 2000, costNano: 4_000_000_000 },
    ]);

    const body = await report.report(owner, {});

    expect(body.dimensions.apiCall.used).toBe(2000);
    expect(body.dimensions.apiCall.limit).toBe(1000);
    expect(body.dimensions.apiCall.remaining).toBe(-1000);
    expect(body.totalCostNano).toBe(4_000_000_000);
  });

  it('IT-RPT-03 says there is nothing to report for a tenant with no subscription', async () => {
    const owner = await tenantWithoutSubscription('Report No Plan');

    await expect(report.report(owner, {})).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

                                                                                      
  async function counts(): Promise<Record<string, number>> {
    const tables = ['usage_events', 'subscriptions', 'usage_rollups'];
    const answer: Record<string, number> = {};
    for (const table of tables) {
      const rows = await application.query(`SELECT count(*) AS count FROM ${table}`);
      answer[table] = Number(rows.rows[0]?.['count']);
    }
    return answer;
  }

  async function tenant(name: string): Promise<string> {
    const id = await tenantWithoutSubscription(name);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', $2, $3)`,
      [id, PERIOD_START, PERIOD_END],
    );
    return id;
  }

                                                
  async function tenantWithoutSubscription(name: string): Promise<string> {
    tenants += 1;
    const created = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, `report-${tenants}-${Date.now()}`],
    );
    const id = created.rows[0]?.['id'];
    if (typeof id !== 'string') {
      throw new Error('the tenant was not created.');
    }
    return id;
  }

  async function events(
    owner: string,
    prefix: string,
    periodStart: Date,
    periodEnd: Date,
    rows: readonly Row[],
  ): Promise<void> {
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
          periodStart,
          periodEnd,
        ],
      );
    }
  }
});
