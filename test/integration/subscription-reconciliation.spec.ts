import { join } from 'node:path';
import { validateConfiguration } from '../../src/config/validate';
import type { ServiceConfiguration } from '../../src/config/configuration';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { compareViews, viewOfLocal } from '../../src/jobs/reconciliation';
import type { ReconciliationDrift, SubscriptionView } from '../../src/jobs/reconciliation';
import { ReconciliationStore } from '../../src/jobs/reconciliation-store';
import { SubscriptionReconciliationJob } from '../../src/jobs/subscription-reconciliation';
import { PaymentAdapter } from '../../src/payments/payment-adapter';
import { PaymentDouble } from '../helpers/payment-double';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                             
  
                                                                                              
                                                                                                  
                                                                                               
                                                                
   

const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

interface StoredIssue {
  readonly tenantId: string;
  readonly issueType: string;
  readonly expectedState: Record<string, unknown>;
  readonly actualState: Record<string, unknown>;
  readonly status: string;
  readonly resolvedAt: Date | null;
}

interface StoredAlert {
  readonly tenantId: string | null;
  readonly alertType: string;
  readonly severity: string;
  readonly message: string;
}

interface MirrorRow {
  readonly planCode: string;
  readonly status: string;
  readonly currentPeriodStart: string;
  readonly currentPeriodEnd: string;
  readonly cancelAtPeriodEnd: boolean;
  readonly providerCustomerId: string;
  readonly providerSubscriptionId: string;
}

describe('the reconciliation', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let reads: ReadLayer;
  let store: ReconciliationStore;
  let provider: PaymentDouble;
  let job: SubscriptionReconciliationJob;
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
    store = new ReconciliationStore(application, reads);
    provider = new PaymentDouble();
    provider.install();
    job = new SubscriptionReconciliationJob(new PaymentAdapter(configurationOf()), store);
  }, 600_000);

  afterAll(async () => {
    provider?.restore();
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-JOB-04 records one issue and one alert for a drift', async () => {
    const owner = await tenant('Reconciliation Drift');
    const drift = await driftFor(owner, { status: 'past_due' });

    await store.recordDrift(await mirrorRow(owner), drift);

    const issues = await issuesFor(owner);
    const raised = await alertsFor(owner);

    expect(issues).toHaveLength(1);
    expect(issues[0]?.issueType).toBe('status_mismatch');
    expect(issues[0]?.status).toBe('open');
    expect(issues[0]?.resolvedAt).toBeNull();

    expect(raised).toHaveLength(1);
    expect(raised[0]?.alertType).toBe('reconciliation_mismatch');
    expect(raised[0]?.severity).toBe('warning');
    expect(raised[0]?.tenantId).toBe(owner);
    expect(raised[0]?.message).toContain('the status');
  });

  it('IT-JOB-04 stores the two compared views inside the issue', async () => {
    const owner = await tenant('Reconciliation Documents');
    const drift = await driftFor(owner, { planCode: 'free', status: 'past_due' });

    await store.recordDrift(await mirrorRow(owner), drift);

    const issue = (await issuesFor(owner))[0];

    expect(issue?.expectedState).toEqual({
      planCode: 'pro',
      status: 'active',
      currentPeriodStart: PERIOD_START.toISOString(),
      currentPeriodEnd: PERIOD_END.toISOString(),
      cancelAtPeriodEnd: false,
      differences: ['planCode', 'status'],
    });
    expect(issue?.actualState).toEqual({
      planCode: 'free',
      status: 'past_due',
      currentPeriodStart: PERIOD_START.toISOString(),
      currentPeriodEnd: PERIOD_END.toISOString(),
      cancelAtPeriodEnd: false,
      differences: ['planCode', 'status'],
    });
  });

  it('IT-JOB-04 records no second issue and no second alert while the drift is open', async () => {
    const owner = await tenant('Reconciliation Persistent');
    const drift = await driftFor(owner, { status: 'past_due' });

    await store.recordDrift(await mirrorRow(owner), drift);
    await store.recordDrift(await mirrorRow(owner), drift);

    expect(await issuesFor(owner)).toHaveLength(1);
    expect(await alertsFor(owner)).toHaveLength(1);
  });

  it('IT-JOB-04 records an alert with no tenant and no issue for a subscription it cannot place', async () => {
    const before = await issueCount();
    await store.recordUnresolved('sub_provider_only_0001');

    const answer = await application.query(
      `SELECT tenant_id, alert_type, severity, message FROM alerts
       WHERE message LIKE '%sub_provider_only_0001%'`,
    );

    expect(answer.rows).toHaveLength(1);
    expect(answer.rows[0]?.['tenant_id']).toBeNull();
    expect(answer.rows[0]?.['alert_type']).toBe('reconciliation_mismatch');
    expect(answer.rows[0]?.['severity']).toBe('warning');
    expect(String(answer.rows[0]?.['message'])).toContain('sub_provider_only_0001');
    expect(await issueCount()).toBe(before);
  });

  it('IT-JOB-04 leaves the subscription row exactly as it was', async () => {
    const owner = await tenant('Reconciliation No Repair');
    const before = await subscriptionRow(owner);
    const drift = await driftFor(owner, { status: 'past_due' });

    await store.recordDrift(await mirrorRow(owner), drift);

    expect(await subscriptionRow(owner)).toEqual(before);
  });

  it('IT-JOB-04 asks the tenant whether it already has an open issue', async () => {
    const owner = await tenant('Reconciliation Open Issue');
    const drift = await driftFor(owner, { status: 'past_due' });

    expect(await store.hasOpenIssue(owner)).toBe(false);

    await store.recordDrift(await mirrorRow(owner), drift);

    expect(await store.hasOpenIssue(owner)).toBe(true);
  });

  it('IT-JOB-04 writes neither an issue nor an alert when the two views agree', async () => {
    const owner = await tenant('Reconciliation Agreement');
    const row = await subscriptionRow(owner);
    provider.answerSubscriptionsWith([providerView(row)]);

    await job.body();

    expect(await issuesFor(owner)).toEqual([]);
    expect(await alertsFor(owner)).toEqual([]);
  });

  it('IT-JOB-04 records one issue and one alert for a drift, and asks the provider once', async () => {
    const owner = await tenant('Reconciliation Job Drift');
    const row = await subscriptionRow(owner);
    provider.answerSubscriptionsWith([providerView(row, { status: 'past_due' })]);
    const before = provider.calls;

    await job.body();

    const issues = await issuesFor(owner);
    const alerts = await alertsFor(owner);

    expect(issues).toHaveLength(1);
    expect(issues[0]?.issueType).toBe('status_mismatch');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.message).toContain('the status');

    expect(provider.calls - before).toBe(1);
    expect(provider.lastRequest?.method).toBe('GET');
    expect(provider.lastRequest?.url).toContain('/v1/subscriptions');
  });

  it('IT-JOB-04 records no second issue and no second alert while the drift is open', async () => {
    const owner = await tenant('Reconciliation Job Persistent');
    const row = await subscriptionRow(owner);
    provider.answerSubscriptionsWith([providerView(row, { status: 'past_due' })]);

    await job.body();
    await job.body();

    expect(await issuesFor(owner)).toHaveLength(1);
    expect(await alertsFor(owner)).toHaveLength(1);
  });

  it('IT-JOB-04 records an alert with no tenant for a subscription it cannot place', async () => {
    provider.answerSubscriptionsWith([
      {
        id: 'sub_provider_only_0002',
        customer: 'cus_provider_only_0002',
        status: 'active',
        current_period_start: Math.floor(PERIOD_START.getTime() / 1000),
        current_period_end: Math.floor(PERIOD_END.getTime() / 1000),
        canceled_at: null,
        metadata: { plan_code: 'pro' },
      },
    ]);

    await job.body();

    const answer = await application.query(
      `SELECT tenant_id, alert_type, severity, message FROM alerts
       WHERE message LIKE '%sub_provider_only_0002%'`,
    );

    expect(answer.rows).toHaveLength(1);
    expect(answer.rows[0]?.['tenant_id']).toBeNull();
    expect(String(answer.rows[0]?.['message'])).toContain('sub_provider_only_0002');
  });

  it('IT-JOB-04 leaves the subscription row exactly as it was', async () => {
    const owner = await tenant('Reconciliation Job No Repair');
    const row = await subscriptionRow(owner);
    provider.answerSubscriptionsWith([
      providerView(row, { status: 'past_due', metadata: { plan_code: 'free' } }),
    ]);

    await job.body();

    expect(await subscriptionRow(owner)).toEqual(row);
  });

                                                                  
  function providerView(
    row: MirrorRow,
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> {
    return {
      id: row.providerSubscriptionId,
      customer: row.providerCustomerId,
      status: 'active',
      current_period_start: Math.floor(PERIOD_START.getTime() / 1000),
      current_period_end: Math.floor(PERIOD_END.getTime() / 1000),
      canceled_at: null,
      metadata: { plan_code: row.planCode },
      ...overrides,
    };
  }

                                                                         
  async function driftFor(
    owner: string,
    provider: Partial<SubscriptionView>,
  ): Promise<ReconciliationDrift> {
    const row = await mirrorRow(owner);
    const drift = compareViews(viewOfLocal(row), {
      planCode: row.planCode,
      status: row.status,
      currentPeriodStart: row.periodStart.toISOString(),
      currentPeriodEnd: row.periodEnd.toISOString(),
      cancelAtPeriodEnd: row.cancelAtPeriodEnd,
      ...provider,
    });

    if (drift === null) {
      throw new Error('the two views agree, so there is no drift to record.');
    }
    return drift;
  }

                                                               
  async function mirrorRow(owner: string) {
    const rows = (await store.mirror()).filter((row) => row.tenantId === owner);
    const row = rows[0];
    if (row === undefined) {
      throw new Error('the tenant holds no subscription.');
    }
    return row;
  }

  async function issueCount(): Promise<number> {
    const answer = await application.query('SELECT count(*) AS count FROM reconciliation_issues');
    return Number(answer.rows[0]?.['count']);
  }

  async function issuesFor(owner: string): Promise<StoredIssue[]> {
    const answer = await application.query(
      `SELECT tenant_id, issue_type, expected_state, actual_state, status, resolved_at
       FROM reconciliation_issues
       WHERE tenant_id = $1
       ORDER BY detected_at`,
      [owner],
    );

    return answer.rows.map((row) => ({
      tenantId: String(row['tenant_id']),
      issueType: String(row['issue_type']),
      expectedState: row['expected_state'] as Record<string, unknown>,
      actualState: row['actual_state'] as Record<string, unknown>,
      status: String(row['status']),
      resolvedAt: row['resolved_at'] instanceof Date ? row['resolved_at'] : null,
    }));
  }

  async function alertsFor(owner: string): Promise<StoredAlert[]> {
    const answer = await application.query(
      `SELECT tenant_id, alert_type, severity, message FROM alerts
       WHERE tenant_id = $1
       ORDER BY created_at`,
      [owner],
    );

    return answer.rows.map((row) => ({
      tenantId: typeof row['tenant_id'] === 'string' ? row['tenant_id'] : null,
      alertType: String(row['alert_type']),
      severity: String(row['severity']),
      message: String(row['message']),
    }));
  }

  async function subscriptionRow(owner: string): Promise<MirrorRow> {
    const answer = await application.query(
      `SELECT plan_code, status, current_period_start, current_period_end, cancel_at_period_end,
              provider_customer_id, provider_subscription_id
       FROM subscriptions
       WHERE tenant_id = $1`,
      [owner],
    );

    const row = answer.rows[0];
    if (row === undefined) {
      throw new Error('the tenant holds no subscription.');
    }

    return {
      planCode: String(row['plan_code']),
      status: String(row['status']),
      currentPeriodStart: new Date(String(row['current_period_start'])).toISOString(),
      currentPeriodEnd: new Date(String(row['current_period_end'])).toISOString(),
      cancelAtPeriodEnd: row['cancel_at_period_end'] === true,
      providerCustomerId: String(row['provider_customer_id']),
      providerSubscriptionId: String(row['provider_subscription_id']),
    };
  }

  async function tenant(name: string): Promise<string> {
    tenants += 1;
    const created = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, `reconciliation-${tenants}-${Date.now()}`],
    );
    const id = created.rows[0]?.['id'];
    if (typeof id !== 'string') {
      throw new Error('the tenant was not created.');
    }
    await application.query(
      `INSERT INTO subscriptions (
         tenant_id, plan_code, status, current_period_start, current_period_end,
         provider, provider_customer_id, provider_subscription_id
       )
       VALUES ($1, 'pro', 'active', $2, $3, 'stripe', $4, $5)`,
      [
        id,
        PERIOD_START,
        PERIOD_END,
        `cus_reconciliation_${tenants}`,
        `sub_reconciliation_${tenants}`,
      ],
    );
    return id;
  }
});

                                                                   
function configurationOf(): ServiceConfiguration {
  const environment: NodeJS.ProcessEnv = {
    JWT_SECRET: 'meterline-test-signing-secret-value-0001',
    DATABASE_URL: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    DATABASE_STATEMENT_TIMEOUT_MS: '15000',
    MIGRATIONS_DIR: MIGRATIONS,
    STRIPE_PROTOCOL: 'http',
    PAYMENT_PROVIDER: 'mock',
    STRIPE_HOST: 'localhost',
    STRIPE_PORT: '9100',
    STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
    STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
    STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
    PUBLIC_BASE_URL: 'http://localhost:3200',
  };

  const result = validateConfiguration(environment);
  if (!result.ok) {
    throw new Error(
      `the configuration was refused: ${result.problems.map((problem) => problem.variable).join(', ')}`,
    );
  }
  return result.config;
}
