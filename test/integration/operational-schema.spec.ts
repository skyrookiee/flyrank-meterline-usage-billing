import { join } from 'node:path';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                                                            
              
  
                                                                                         
                                                                                         
                                                                                            
                                                                                     
                                                   
   

const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');

const PROVIDER_EVENTS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'provider', type: 'text', nullable: 'NO', default: null },
  { name: 'provider_event_id', type: 'text', nullable: 'NO', default: null },
  { name: 'event_type', type: 'text', nullable: 'NO', default: null },
  { name: 'signature_valid', type: 'bool', nullable: 'NO', default: null },
  { name: 'outcome', type: 'provider_event_outcome', nullable: 'NO', default: null },
  { name: 'payload', type: 'jsonb', nullable: 'NO', default: null },
  { name: 'received_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'processed_at', type: 'timestamptz', nullable: 'YES', default: null },
];

const JOB_RUNS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'job_name', type: 'text', nullable: 'NO', default: null },
  { name: 'status', type: 'job_status', nullable: 'NO', default: null },
  { name: 'attempt', type: 'int4', nullable: 'NO', default: null },
  { name: 'started_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'finished_at', type: 'timestamptz', nullable: 'YES', default: null },
  { name: 'error_code', type: 'text', nullable: 'YES', default: null },
  { name: 'error_message', type: 'text', nullable: 'YES', default: null },
];

const RECONCILIATION_ISSUES_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'issue_type', type: 'text', nullable: 'NO', default: null },
  { name: 'expected_state', type: 'jsonb', nullable: 'NO', default: null },
  { name: 'actual_state', type: 'jsonb', nullable: 'NO', default: null },
  { name: 'status', type: 'issue_status', nullable: 'NO', default: 'open' },
  { name: 'detected_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'resolved_at', type: 'timestamptz', nullable: 'YES', default: null },
];

const ALERTS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'YES', default: null },
  { name: 'alert_type', type: 'text', nullable: 'NO', default: null },
  { name: 'severity', type: 'alert_severity', nullable: 'NO', default: null },
  { name: 'message', type: 'text', nullable: 'NO', default: null },
  { name: 'status', type: 'alert_status', nullable: 'NO', default: 'open' },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'usage_dimension', type: 'usage_dimension', nullable: 'YES', default: null },
  { name: 'threshold_percent', type: 'int4', nullable: 'YES', default: null },
  { name: 'used_quantity', type: 'int8', nullable: 'YES', default: null },
  { name: 'limit_quantity', type: 'int8', nullable: 'YES', default: null },
  { name: 'period_start', type: 'timestamptz', nullable: 'YES', default: null },
  { name: 'period_end', type: 'timestamptz', nullable: 'YES', default: null },
];

interface Refusal {
  readonly code: string;
  readonly constraint: string | undefined;
  readonly message: string;
}

                                                               
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('the provider event, job run, issue and alert schema', () => {
  let database: TestDatabase;
  let admin: DatabaseClient;
  const clients: DatabaseClient[] = [];

  beforeAll(() => {
    database = startTestDatabase();
    admin = new DatabaseClient({
      url: database.url,
      maxConnections: 2,
      statementTimeoutMs: 30_000,
    });
  }, 600_000);

  afterAll(async () => {
    for (const client of clients) {
      await client.close().catch(() => undefined);
    }
    await admin?.close().catch(() => undefined);
    database?.stop();
  });

                                                      
  function urlOf(name: string): string {
    return database.url.replace(/\/[^/]*$/, `/${name}`);
  }

                                                                         
  async function migratedDatabase(name: string): Promise<DatabaseClient> {
    await admin.query(`CREATE DATABASE ${name}`);
    const client = new DatabaseClient({
      url: urlOf(name),
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    clients.push(client);
    await new MigrationRunner(client, readMigrations(MIGRATIONS)).apply();
    return client;
  }

                                                                                            
  async function refuses(
    client: DatabaseClient,
    text: string,
    values: readonly unknown[] = [],
  ): Promise<Refusal> {
    try {
      await client.query(text, values);
    } catch (error) {
      const failure = error as { code?: string; constraint?: string; message?: string };
      return {
        code: failure.code ?? '',
        constraint: failure.constraint,
        message: failure.message ?? '',
      };
    }
    throw new Error('The statement was accepted, and it should have been refused.');
  }

  async function insertTenant(client: DatabaseClient, slug: string): Promise<string> {
    const answer = await client.query(
      'INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id',
      ['Acme Instruments', slug],
    );
    return String(answer.rows[0]?.['id']);
  }

  async function insertProviderEvent(
    client: DatabaseClient,
    changes: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> {
    const answer = await client.query(
      `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
         outcome, payload)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        changes['provider'] ?? 'stripe',
        changes['provider_event_id'] ?? 'evt_001',
        changes['event_type'] ?? 'customer.subscription.updated',
        changes['signature_valid'] ?? true,
        changes['outcome'] ?? 'applied',
        changes['payload'] ?? { id: 'evt_001', type: 'customer.subscription.updated' },
      ],
    );
    return answer.rows[0] ?? {};
  }

  async function insertJobRun(
    client: DatabaseClient,
    changes: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> {
    const answer = await client.query(
      `INSERT INTO job_runs (job_name, status, attempt, error_code, error_message)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        changes['job_name'] ?? 'rollup',
        changes['status'] ?? 'running',
        changes['attempt'] ?? 1,
        changes['error_code'] ?? null,
        changes['error_message'] ?? null,
      ],
    );
    return answer.rows[0] ?? {};
  }

  async function insertAlert(
    client: DatabaseClient,
    changes: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> {
    const answer = await client.query(
      `INSERT INTO alerts (tenant_id, alert_type, severity, message, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        changes['tenant_id'] ?? null,
        changes['alert_type'] ?? 'job_failed',
        changes['severity'] ?? 'warning',
        changes['message'] ?? 'The job rollup failed after 3 attempts (category: timeout).',
        changes['status'] ?? 'open',
      ],
    );
    return answer.rows[0] ?? {};
  }

  describe('the catalogue', () => {
    it('IT-SCH-03 has the four tables', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_a');

      const tables = await client.query(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = 'public'
           AND table_name IN ('provider_events', 'job_runs', 'reconciliation_issues', 'alerts')
         ORDER BY table_name`,
      );

      expect(tables.rows.map((row) => row['table_name'])).toEqual([
        'alerts',
        'job_runs',
        'provider_events',
        'reconciliation_issues',
      ]);
    });

    it('has every column with the stated type, nullability and default', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_b');

      for (const [table, expected] of [
        ['provider_events', PROVIDER_EVENTS_COLUMNS],
        ['job_runs', JOB_RUNS_COLUMNS],
        ['reconciliation_issues', RECONCILIATION_ISSUES_COLUMNS],
        ['alerts', ALERTS_COLUMNS],
      ] as const) {
        const columns = await client.query(
          `SELECT column_name, udt_name, is_nullable, column_default
           FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = $1
           ORDER BY ordinal_position`,
          [table],
        );

        expect(columns.rows.map((row) => row['column_name'])).toEqual(
          expected.map((column) => column.name),
        );
        expect(columns.rows.map((row) => row['udt_name'])).toEqual(
          expected.map((column) => column.type),
        );
        expect(columns.rows.map((row) => row['is_nullable'])).toEqual(
          expected.map((column) => column.nullable),
        );

        for (const [index, column] of expected.entries()) {
          const actual = columns.rows[index]?.['column_default'];
          if (column.default === null) {
            expect(actual).toBeNull();
          } else {
            expect(String(actual)).toContain(column.default);
          }
        }
      }
    });

    it('has every named constraint', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_c');

      const constraints = await client.query(
        `SELECT conname FROM pg_constraint
         WHERE conrelid IN ('provider_events'::regclass, 'job_runs'::regclass,
                            'reconciliation_issues'::regclass, 'alerts'::regclass)
         ORDER BY conname`,
      );
      const names = constraints.rows.map((row) => row['conname']);

      expect(names).toContain('provider_events_provider_valid');
      expect(names).toContain('job_runs_attempt_positive');

      console.log('the constraints', names);
    });

    it('has every named index', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_d');

      const indexes = await client.query(
        `SELECT indexname, indexdef FROM pg_indexes
         WHERE schemaname = 'public'
           AND tablename IN ('provider_events', 'job_runs', 'reconciliation_issues', 'alerts')
         ORDER BY indexname`,
      );
      const defined = new Map(
        indexes.rows.map((row) => [String(row['indexname']), String(row['indexdef'])]),
      );

      expect(defined.get('provider_events_provider_event_id')).toContain('CREATE UNIQUE INDEX');
      expect(defined.get('job_runs_recent_idx')).toContain('CREATE INDEX');
      expect(defined.get('reconciliation_issues_tenant_idx')).toContain('CREATE INDEX');
      expect(defined.get('alerts_status_idx')).toContain('CREATE INDEX');

      console.log('the indexes', [...defined.entries()]);
    });

    it('never lets a floating-point or exact-numeric column into the schema', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_e');

      const floats = await client.query(
        `SELECT table_name, column_name, data_type FROM information_schema.columns
         WHERE table_schema = 'public'
           AND data_type IN ('real', 'double precision', 'numeric', 'decimal')
         ORDER BY table_name, column_name`,
      );

      expect(floats.rows).toEqual([]);
    });

    it('keeps the alert when its tenant goes, and the issue when its tenant stays', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_f');

      const references = await client.query(
        `SELECT conname, confdeltype FROM pg_constraint
         WHERE contype = 'f' AND conrelid IN ('reconciliation_issues'::regclass,
                                              'alerts'::regclass)
         ORDER BY conname`,
      );

                                          
      expect(references.rows.map((row) => row['conname'])).toEqual([
        'alerts_tenant_id_fkey',
        'reconciliation_issues_tenant_id_fkey',
      ]);
      expect(references.rows.map((row) => row['confdeltype'])).toEqual(['n', 'r']);

                                                                             
      const columns = await client.query(
        `SELECT table_name FROM information_schema.columns
         WHERE table_schema = 'public' AND column_name = 'tenant_id'
           AND table_name IN ('provider_events', 'job_runs', 'reconciliation_issues', 'alerts')
         ORDER BY table_name`,
      );
      expect(columns.rows.map((row) => row['table_name'])).toEqual([
        'alerts',
        'reconciliation_issues',
      ]);
    });

    it('keeps the alert free of any reference to the job run', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_g');

      const references = await client.query(
        `SELECT conname FROM pg_constraint
         WHERE contype = 'f' AND conrelid = 'alerts'::regclass`,
      );

      expect(references.rows.map((row) => row['conname'])).toEqual(['alerts_tenant_id_fkey']);
    });
  });

  describe('the provider receipt', () => {
    it('records the provider’s identifier and the signature verdict verbatim', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_h');

      const receipt = await insertProviderEvent(client, {
        provider_event_id: 'evt_001',
        signature_valid: false,
        outcome: 'rejected',
      });

      expect(receipt['provider_event_id']).toBe('evt_001');
      expect(receipt['signature_valid']).toBe(false);
      expect(receipt['outcome']).toBe('rejected');
      expect(receipt['payload']).toEqual({ id: 'evt_001', type: 'customer.subscription.updated' });

      console.log('the receipt', receipt);
    });

    it('refuses a redelivered event', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_i');
      await insertProviderEvent(client, { provider_event_id: 'evt_001' });

      const refusal = await refuses(
        client,
        `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
           outcome, payload)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        ['stripe', 'evt_001', 'customer.subscription.updated', true, 'applied', { id: 'evt_001' }],
      );
      expect(refusal.code).toBe('23505');
      expect(refusal.constraint).toBe('provider_events_provider_event_id');
      console.log('the refusal', refusal.message);

      const remaining = await client.query('SELECT count(*) AS total FROM provider_events');
      expect(Number(remaining.rows[0]?.['total'])).toBe(1);
    });

    it('refuses a redelivered event that arrives while the first is still being applied', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_j');

      const other = new DatabaseClient({
        url: urlOf('meterline_it_sch_03_j'),
        maxConnections: 2,
        statementTimeoutMs: 30_000,
      });
      clients.push(other);

      const first = client.transaction(async (tx) => {
        await tx.query(
          `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
             outcome, payload)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            'stripe',
            'evt_001',
            'customer.subscription.updated',
            true,
            'applied',
            { id: 'evt_001' },
          ],
        );
        await wait(300);
      });
      await wait(100);

      const refusal = await refuses(
        other,
        `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
           outcome, payload)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        ['stripe', 'evt_001', 'customer.subscription.updated', true, 'applied', { id: 'evt_001' }],
      );
      await first;

      expect(refusal.code).toBe('23505');
      expect(refusal.constraint).toBe('provider_events_provider_event_id');

      const remaining = await client.query('SELECT count(*) AS total FROM provider_events');
      expect(Number(remaining.rows[0]?.['total'])).toBe(1);
    });

    it('refuses a provider outside the integrated set', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_k');

      const refusal = await refuses(
        client,
        `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
           outcome, payload)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        ['paypal', 'evt_001', 'customer.subscription.updated', true, 'applied', { id: 'evt_001' }],
      );
      expect(refusal.code).toBe('23514');
      expect(refusal.constraint).toBe('provider_events_provider_valid');

      const remaining = await client.query('SELECT count(*) AS total FROM provider_events');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });

    it('refuses an outcome outside the closed set and accepts each of the four', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_l');

      const refusal = await refuses(
        client,
        `INSERT INTO provider_events (provider, provider_event_id, event_type, signature_valid,
           outcome, payload)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        ['stripe', 'evt_001', 'customer.subscription.updated', true, 'refused', { id: 'evt_001' }],
      );
      expect(refusal.code).toBe('22P02');
      expect(refusal.message).toContain('provider_event_outcome');
      expect(refusal.message).toContain('refused');

      for (const outcome of ['applied', 'duplicate', 'ignored', 'rejected']) {
        await insertProviderEvent(client, {
          provider_event_id: `evt_${outcome}`,
          outcome,
        });
      }

      const remaining = await client.query('SELECT count(*) AS total FROM provider_events');
      expect(Number(remaining.rows[0]?.['total'])).toBe(4);
    });
  });

  describe('the job run', () => {
    it('refuses a run that claims to be below the first attempt', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_m');

      const zero = await refuses(
        client,
        'INSERT INTO job_runs (job_name, status, attempt) VALUES ($1, $2, $3)',
        ['rollup', 'running', 0],
      );
      expect(zero.code).toBe('23514');
      expect(zero.constraint).toBe('job_runs_attempt_positive');

      const negative = await refuses(
        client,
        'INSERT INTO job_runs (job_name, status, attempt) VALUES ($1, $2, $3)',
        ['rollup', 'running', -1],
      );
      expect(negative.constraint).toBe('job_runs_attempt_positive');

      const remaining = await client.query('SELECT count(*) AS total FROM job_runs');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });

    it('accepts a run whose first attempt is running', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_n');

      const run = await insertJobRun(client, { attempt: 1, status: 'running' });

      expect(run['attempt']).toBe(1);
      expect(run['status']).toBe('running');
      expect(run['finished_at']).toBeNull();
    });

    it('records a job that failed twice and succeeded on the third attempt', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_o');

      await insertJobRun(client, { attempt: 1, status: 'failed', error_code: 'timeout' });
      await insertJobRun(client, { attempt: 2, status: 'failed', error_code: 'timeout' });
      await insertJobRun(client, { attempt: 3, status: 'succeeded' });

      const runs = await client.query('SELECT attempt, status FROM job_runs ORDER BY attempt');
      expect(runs.rows.map((row) => [row['attempt'], row['status']])).toEqual([
        [1, 'failed'],
        [2, 'failed'],
        [3, 'succeeded'],
      ]);
    });

    it('refuses a status outside the closed set', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_p');

      const refusal = await refuses(
        client,
        'INSERT INTO job_runs (job_name, status, attempt) VALUES ($1, $2, $3)',
        ['rollup', 'cancelled', 1],
      );
      expect(refusal.code).toBe('22P02');
      expect(refusal.message).toContain('job_status');
    });
  });

  describe('the reconciliation issue', () => {
    it('is open until the reconciliation says it is resolved', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_q');
      const tenant = await insertTenant(client, 'acme');

      const issue = await client.query(
        `INSERT INTO reconciliation_issues (tenant_id, issue_type, expected_state, actual_state)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [tenant, 'subscription_plan_mismatch', { plan: 'pro' }, { plan: 'free' }],
      );
      const row = issue.rows[0];

      expect(row?.['status']).toBe('open');
      expect(row?.['resolved_at']).toBeNull();
      expect(row?.['expected_state']).toEqual({ plan: 'pro' });
      expect(row?.['actual_state']).toEqual({ plan: 'free' });
    });

    it('refuses a status outside the closed set', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_r');
      const tenant = await insertTenant(client, 'acme');

      const refusal = await refuses(
        client,
        `INSERT INTO reconciliation_issues (tenant_id, issue_type, expected_state, actual_state, status)
         VALUES ($1, $2, $3, $4, $5)`,
        [tenant, 'subscription_plan_mismatch', { plan: 'pro' }, { plan: 'free' }, 'ignored'],
      );
      expect(refusal.code).toBe('22P02');
      expect(refusal.message).toContain('issue_status');

      const remaining = await client.query('SELECT count(*) AS total FROM reconciliation_issues');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });

    it('leaves the pairing of a resolved status with a moment to the job that writes it', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_s');
      const tenant = await insertTenant(client, 'acme');

      const issue = await client.query(
        `INSERT INTO reconciliation_issues (tenant_id, issue_type, expected_state, actual_state, status)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING status, resolved_at`,
        [tenant, 'subscription_plan_mismatch', { plan: 'pro' }, { plan: 'free' }, 'resolved'],
      );

      expect(issue.rows[0]?.['status']).toBe('resolved');
      expect(issue.rows[0]?.['resolved_at']).toBeNull();
    });
  });

  describe('the alert', () => {
    it('keeps its content when the tenant it concerns is removed', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_t');
      const tenant = await insertTenant(client, 'acme');

      await insertAlert(client, { tenant_id: tenant });
      await insertAlert(client, { tenant_id: null });

      await client.query('DELETE FROM tenants WHERE id = $1', [tenant]);

      const alerts = await client.query(
        'SELECT tenant_id, alert_type, severity, message, status FROM alerts ORDER BY created_at',
      );

      expect(alerts.rows).toHaveLength(2);
      expect(alerts.rows[0]?.['tenant_id']).toBeNull();
      expect(alerts.rows[0]?.['alert_type']).toBe('job_failed');
      expect(alerts.rows[0]?.['severity']).toBe('warning');
      expect(alerts.rows[0]?.['message']).toBe(
        'The job rollup failed after 3 attempts (category: timeout).',
      );
      expect(alerts.rows[0]?.['status']).toBe('open');
      expect(alerts.rows[1]?.['tenant_id']).toBeNull();

      console.log('the alert after its tenant went', alerts.rows[0]);
    });

    it('refuses an alert naming a tenant that does not exist', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_u');

      const refusal = await refuses(
        client,
        'INSERT INTO alerts (tenant_id, alert_type, severity, message) VALUES ($1, $2, $3, $4)',
        ['00000000-0000-0000-0000-000000000000', 'job_failed', 'warning', 'The job failed.'],
      );
      expect(refusal.code).toBe('23503');
      expect(refusal.constraint).toBe('alerts_tenant_id_fkey');

      const remaining = await client.query('SELECT count(*) AS total FROM alerts');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });

    it('refuses a severity and a status outside the closed sets', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_v');

      const severity = await refuses(
        client,
        'INSERT INTO alerts (alert_type, severity, message) VALUES ($1, $2, $3)',
        ['job_failed', 'fatal', 'The job failed.'],
      );
      expect(severity.code).toBe('22P02');
      expect(severity.message).toContain('alert_severity');

      const status = await refuses(
        client,
        'INSERT INTO alerts (alert_type, severity, message, status) VALUES ($1, $2, $3, $4)',
        ['job_failed', 'warning', 'The job failed.', 'ignored'],
      );
      expect(status.code).toBe('22P02');
      expect(status.message).toContain('alert_status');

      const remaining = await client.query('SELECT count(*) AS total FROM alerts');
      expect(Number(remaining.rows[0]?.['total'])).toBe(0);
    });

    it('defaults to open and accepts each of the permitted severities and statuses', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_w');

      const opened = await insertAlert(client, { alert_type: 'job_failed' });
      expect(opened['status']).toBe('open');

      for (const severity of ['info', 'warning', 'critical']) {
        await insertAlert(client, { alert_type: 'job_failed', severity, message: 'Something.' });
      }
      for (const status of ['open', 'acknowledged', 'resolved']) {
        await insertAlert(client, {
          alert_type: 'job_failed',
          severity: 'info',
          message: 'Something.',
          status,
        });
      }

      const remaining = await client.query('SELECT count(*) AS total FROM alerts');
      expect(Number(remaining.rows[0]?.['total'])).toBe(7);
    });

    it('names the job that raised it in its own words and holds no run reference', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_x');

      const run = await insertJobRun(client, {
        job_name: 'rollup',
        status: 'failed',
        attempt: 3,
        error_code: 'timeout',
      });

      const alert = await insertAlert(client, {
        alert_type: 'job_failed',
        severity: 'critical',
        message: `The job ${String(run['job_name'])} failed after ${String(run['attempt'])} attempts (category: ${String(run['error_code'])}).`,
      });

      expect(alert['message']).toContain('rollup');
      expect(alert['message']).toContain('3 attempts');
      expect(alert['message']).toContain('timeout');
      expect(alert['id']).not.toBe(run['id']);

      const columns = await client.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'alerts'`,
      );
      const names = columns.rows.map((row) => row['column_name']);
      expect(names).not.toContain('job_run_id');
      expect(names).not.toContain('job_name');
    });
  });

  describe('the provenance', () => {
    it('records this increment’s migration with its checksum', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_y');
      const runner = new MigrationRunner(client, readMigrations(MIGRATIONS));
      const expected = readMigrations(MIGRATIONS).map((migration) => migration.version);

      const status = await runner.status();

      expect(status.recorded).toEqual(expected);
      expect(status.pending).toEqual([]);
      expect(status.changed).toEqual([]);
      expect(status.unknown).toEqual([]);

      const rows = await client.query(
        'SELECT version, checksum, applied_at FROM schema_migrations ORDER BY version',
      );
      expect(rows.rows).toHaveLength(expected.length);
      for (const row of rows.rows) {
        expect(String(row['checksum'])).toMatch(/^[0-9a-f]{64}$/);
        expect(Number.isNaN(Date.parse(String(row['applied_at'])))).toBe(false);
      }
      console.log('the recorded set', rows.rows);
    });

    it('applies nothing on a second run', async () => {
      const client = await migratedDatabase('meterline_it_sch_03_z');
      const runner = new MigrationRunner(client, readMigrations(MIGRATIONS));
      const expected = readMigrations(MIGRATIONS).map((migration) => migration.version);

      const outcome = await runner.apply();

      expect(outcome.applied).toEqual([]);
      expect(outcome.alreadyApplied).toEqual(expected);
    });
  });
});
