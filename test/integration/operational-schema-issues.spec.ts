   
                                              
  
                                                                                      
                                                                                
   

import {
  startSchemaFixture,
  stopSchemaFixture,
  migratedDatabase,
  refuses,
  insertTenant,
} from './operational-schema-writes';

beforeAll(() => {
  startSchemaFixture();
}, 600_000);

afterAll(async () => {
  await stopSchemaFixture();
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
