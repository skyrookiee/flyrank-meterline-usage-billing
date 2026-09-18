import { join } from 'node:path';
import { PlanCatalogue } from '../../src/costing/plan-catalogue';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { TenantStateReader } from '../../src/identity/tenant-state';
import { UsageLedger } from '../../src/metering/usage-ledger';
import { UsageAdjustments } from '../../src/metering/usage-adjustments';
import { StatementLines } from '../../src/reporting/statement-lines';
import { Statement } from '../../src/reporting/statement';
import { UsageReport } from '../../src/reporting/usage-report';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                        
  
                                                                                            
                                                                                          
                                                                                               
                                                  
   

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

const AI_DETAIL = {
  inputTokens: 1240,
  cachedInputTokens: 640,
  outputTokens: 312,
  reasoningReported: true,
};

describe('the monthly statement', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let reads: ReadLayer;
  let statement: Statement;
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
    const catalogue = new PlanCatalogue(reads);
    statement = new Statement(
      reads,
      catalogue,
      new UsageLedger(application, reads, { now: () => new Date() }),
      new StatementLines(reads),
      new TenantStateReader(application, reads),
      new UsageAdjustments(application, reads),
    );
    report = new UsageReport(
      reads,
      new UsageLedger(application, reads, { now: () => new Date() }),
      catalogue,
      new TenantStateReader(application, reads),
      new UsageAdjustments(application, reads),
    );
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-RPT-07 carries one line per billable item and totals them', async () => {
    const owner = await tenant('Statement Co');
    await call(owner, 'statement-call-1', '2026-10-12T09:14:22.118Z');
    await tokens(owner, 'statement-tokens-1', '2026-10-12T09:15:03.004Z');
    await call(owner, 'statement-call-2', '2026-10-12T09:16:11.500Z');

    const body = await statement.forTenant(owner, {});

    console.log('the statement', JSON.stringify(body));

    expect(body.period.start).toBe('2026-10-01T00:00:00.000Z');
    expect(body.period.end).toBe('2026-11-01T00:00:00.000Z');
    expect(body.plan.code).toBe('free');
    expect(body.plan.name).toBe('Free');

    expect(body.lines).toHaveLength(3);
    expect(body.lines.map((line) => line.dimension)).toEqual(['api_call', 'ai_token', 'api_call']);
    expect(body.lines.map((line) => line.quantity)).toEqual([1, 1552, 1]);
    expect(body.lines.map((line) => line.costNano)).toEqual([2_000_000, 667_200, 2_000_000]);
    expect(body.lines.map((line) => line.costUsd)).toEqual(['0.002000', '0.000667', '0.002000']);
    expect(body.lines.map((line) => line.pricingVersion)).toEqual(['v1', 'v1', 'v1']);
    expect(body.lines.map((line) => line.createdAt)).toEqual([
      '2026-10-12T09:14:22.118Z',
      '2026-10-12T09:15:03.004Z',
      '2026-10-12T09:16:11.500Z',
    ]);
    for (const line of body.lines) {
      expect(line.eventId).toEqual(expect.any(String));
    }

    expect(body.lines[1]?.breakdown).toEqual({
      freshInputTokens: 600,
      freshInputNano: 180_000,
      cachedInputTokens: 640,
      cachedInputNano: 19_200,
      outputTokens: 312,
      outputNano: 468_000,
      overageTokens: 0,
      overageNano: 0,
    });
    expect(body.lines[0]?.breakdown).toBeUndefined();

    expect(body.dimensions.apiCall.used).toBe(2);
    expect(body.dimensions.apiCall.limit).toBe(1000);
    expect(body.dimensions.apiCall.costNano).toBe(4_000_000);
    expect(body.dimensions.apiCall.costUsd).toBe('0.004000');
    expect(body.dimensions.aiToken.used).toBe(1552);
    expect(body.dimensions.aiToken.limit).toBe(100_000);
    expect(body.dimensions.aiToken.costNano).toBe(667_200);
    expect(body.dimensions.aiToken.costUsd).toBe('0.000667');
    expect(body.totals.costNano).toBe(4_667_200);
    expect(body.totals.costUsd).toBe('0.004667');

    const summed = body.lines.reduce((total, line) => total + line.costNano, 0);
    expect(body.totals.costNano).toBe(summed);

                                                                                  
    expect(body.pricing).toEqual({
      version: 'v1',
      apiCallNano: 2_000_000,
      freshInputTokenNano: 300,
      cachedInputTokenNano: 30,
      outputTokenNano: 1500,
    });
  });

  it('IT-RPT-07 agrees with the usage report', async () => {
    const owner = await tenant('Statement Agree Co');
    await call(owner, 'statement-agree-1', '2026-10-12T09:14:22.118Z');
    await tokens(owner, 'statement-agree-2', '2026-10-12T09:15:03.004Z');

    const statementBody = await statement.forTenant(owner, {});
    const reportBody = await report.report(owner, {});

    console.log('the statement beside the report', JSON.stringify(statementBody));

    expect(statementBody.dimensions.apiCall.used).toBe(reportBody.dimensions.apiCall.used);
    expect(statementBody.dimensions.apiCall.costNano).toBe(reportBody.dimensions.apiCall.costNano);
    expect(statementBody.dimensions.aiToken.used).toBe(reportBody.dimensions.aiToken.used);
    expect(statementBody.dimensions.aiToken.costNano).toBe(reportBody.dimensions.aiToken.costNano);
    expect(statementBody.totals.costNano).toBe(reportBody.totals.costNano);
  });

  it('IT-RPT-07 speaks the same names as the report', async () => {
    const owner = await tenant('Statement Names Co');
    await call(owner, 'statement-names-1', '2026-10-12T09:14:22.118Z');

    const statementBody = await statement.forTenant(owner, {});
    const reportBody = await report.report(owner, {});

    console.log('the names', Object.keys(statementBody.dimensions.apiCall));

                                                                                        
                                                                      
    expect(Object.keys(statementBody.dimensions.apiCall).sort()).toEqual(
      Object.keys(reportBody.dimensions.apiCall).sort(),
    );
                                                                
    expect(statementBody.totals.costNano).toBe(reportBody.totals.costNano);
    expect(statementBody.totals.costUsd).toBe(reportBody.totals.costUsd);
    expect(statementBody.totals.currency).toBe(reportBody.totals.currency);

                                                                                        
                                                                
    expect(statementBody.totals.linesNano).toBe(
      statementBody.lines.reduce((total, line) => total + line.costNano, 0),
    );
    expect(statementBody.totals.correctionsNano).toBe(
      statementBody.corrections.reduce((total, one) => total + one.costNanoDelta, 0),
    );

    expect(statementBody.dimensions.apiCall.remaining).toBe(
      reportBody.dimensions.apiCall.remaining,
    );
    expect(statementBody.dimensions.aiToken.remaining).toBe(
      reportBody.dimensions.aiToken.remaining,
    );
    expect(statementBody.dimensions.apiCall.overageNano).toBe(
      reportBody.dimensions.apiCall.overageNano,
    );
    expect(statementBody.dimensions.aiToken.overageUsd).toBe(
      reportBody.dimensions.aiToken.overageUsd,
    );
  });

  it("IT-RPT-07 keeps one tenant's items out of another tenant's statement", async () => {
    const first = await tenant('Statement First');
    const second = await tenant('Statement Second');
    await call(first, 'statement-first-1', '2026-10-12T09:14:22.118Z');
    await call(second, 'statement-second-1', '2026-10-12T09:14:22.118Z');

    const firstBody = await statement.forTenant(first, {});
    const secondBody = await statement.forTenant(second, {});

    expect(firstBody.lines).toHaveLength(1);
    expect(secondBody.lines).toHaveLength(1);
    expect(firstBody.lines[0]?.eventId).not.toBe(secondBody.lines[0]?.eventId);
    expect(JSON.stringify(firstBody)).not.toContain('statement-second-1');
  });

  it('IT-RPT-07 answers an empty period with zero totals', async () => {
    const owner = await tenant('Statement Empty Co');

    const body = await statement.forTenant(owner, {});

    console.log('the statement of an empty period', JSON.stringify(body));

    expect(body.lines).toEqual([]);
    expect(body.dimensions.apiCall.used).toBe(0);
    expect(body.dimensions.apiCall.limit).toBe(1000);
    expect(body.dimensions.apiCall.costNano).toBe(0);
    expect(body.dimensions.aiToken.used).toBe(0);
    expect(body.dimensions.aiToken.costNano).toBe(0);
    expect(body.totals.costNano).toBe(0);
    expect(body.totals.costUsd).toBe('0.000000');
    expect(body.period.start).toBe('2026-10-01T00:00:00.000Z');
  });

  it('IT-RPT-07 leaves the store exactly as it found it', async () => {
    const owner = await tenant('Statement Quiet Co');
    await call(owner, 'statement-quiet-1', '2026-10-12T09:14:22.118Z');

    const before = await counts();
    await statement.forTenant(owner, {});
    const after = await counts();

    expect(after).toEqual(before);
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
    tenants += 1;
    const created = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, `statement-${tenants}-${Date.now()}`],
    );
    const id = String(created.rows[0]?.['id']);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', $2, $3)`,
      [id, PERIOD_START, PERIOD_END],
    );
    return id;
  }

  async function call(owner: string, key: string, createdAt: string): Promise<void> {
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       VALUES ($1, $2, $3, 'api_call', 'api_call', 1, 2000000, $4, $5, null, '"{}"'::jsonb,
               'internal', 'v1', $6)`,
      [owner, key, `fingerprint-${key}`, PERIOD_START, PERIOD_END, createdAt],
    );
  }

  async function tokens(owner: string, key: string, createdAt: string): Promise<void> {
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       VALUES ($1, $2, $3, 'ai_token', 'ai_token', 1552, 667200, $4, $5, $6::jsonb, '"{}"'::jsonb,
               'internal', 'v1', $7)`,
      [
        owner,
        key,
        `fingerprint-${key}`,
        PERIOD_START,
        PERIOD_END,
        JSON.stringify(AI_DETAIL),
        createdAt,
      ],
    );
  }
});
