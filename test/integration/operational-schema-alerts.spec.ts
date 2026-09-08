   
                                              
  
                                                                                      
                                                                                
   

import {
  startSchemaFixture,
  stopSchemaFixture,
  migratedDatabase,
  refuses,
  insertTenant,
  insertJobRun,
  insertAlert,
} from './operational-schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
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
