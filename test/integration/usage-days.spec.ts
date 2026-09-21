import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { daysOfPeriod } from '../../src/reporting/usage-days';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';
import { MIGRATIONS } from './usage-rollup-fixtures';

   
                                 
  
                                                                                         
                                                                                       
                                                                                      
                                      
   

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

describe('the usage by day', () => {
  let database: TestDatabase;
  let application: DatabaseClient;
  let reads: ReadLayer;
  let tenant: string;
  let other: string;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 4,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();
    reads = new ReadLayer(application);

    tenant = await givenTenant(application, 'days@example.com');
    other = await givenTenant(application, 'other-days@example.com');

    await givenEvent(application, tenant, 'days-1', '2026-10-04T09:00:00.000Z', 3, 6_000_000);
    await givenEvent(application, tenant, 'days-2', '2026-10-04T21:00:00.000Z', 2, 4_000_000);
    await givenEvent(application, tenant, 'days-3', '2026-10-05T09:00:00.000Z', 1, 2_000_000);
    await givenEvent(application, other, 'other-1', '2026-10-04T09:00:00.000Z', 9, 18_000_000);
  }, 600_000);

  afterAll(async () => {
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('UT-RPT-07 adds up the events of a day', async () => {
    const days = await daysOfPeriod(reads, tenant, PERIOD_START);

    console.log('the days', days);

    const fourth = days.find((day) => day.day === '2026-10-04');

    expect(fourth?.apiCallQuantity).toBe(5);
    expect(fourth?.apiCallCostNano).toBe(10_000_000);
    expect(fourth?.costNano).toBe(10_000_000);
  });

  it('UT-RPT-07 keeps the days apart', async () => {
    const days = await daysOfPeriod(reads, tenant, PERIOD_START);

    expect(days.map((day) => day.day)).toEqual(['2026-10-04', '2026-10-05']);
  });

  it('UT-RPT-07 adds up to the month the report states', async () => {
    const days = await daysOfPeriod(reads, tenant, PERIOD_START);

    const summed = days.reduce((total, day) => total + day.costNano, 0);

                                                                                       
                                                                                    
            
    const events = await application.query(
      `SELECT sum(cost_nano) AS total FROM usage_events
        WHERE tenant_id = $1 AND period_start = $2`,
      [tenant, PERIOD_START],
    );

    console.log('the days', summed, 'the ledger', events.rows[0]?.['total']);

    expect(summed).toBe(Number(events.rows[0]?.['total']));
    expect(summed).toBe(12_000_000);
  });

  it('UT-RPT-07 reaches no other tenant', async () => {
    const days = await daysOfPeriod(reads, tenant, PERIOD_START);
    const theirs = await daysOfPeriod(reads, other, PERIOD_START);

    console.log('the days of the other tenant', theirs);

    expect(theirs[0]?.apiCallQuantity).toBe(9);
    expect(days.every((day) => day.apiCallQuantity < 9)).toBe(true);
  });

  it('UT-RPT-07 puts a correction in the day of the event it corrects', async () => {
    const event = await application.query(
      `SELECT id FROM usage_events WHERE tenant_id = $1 AND idempotency_key = 'days-1'`,
      [tenant],
    );
    const eventId = String(event.rows[0]?.['id']);

    await application.query(
      `INSERT INTO usage_adjustments (
         tenant_id, event_id, dimension, period_start, quantity_delta, cost_nano_delta, reason
       )
       VALUES ($1, $2, 'api_call', $3, -1, -2000000, 'the request was billed twice')`,
      [tenant, eventId, PERIOD_START],
    );

    const days = await daysOfPeriod(reads, tenant, PERIOD_START);
    const fourth = days.find((day) => day.day === '2026-10-04');

    console.log('the fourth of October', fourth);

    expect(fourth?.apiCallQuantity).toBe(4);
    expect(fourth?.apiCallCostNano).toBe(8_000_000);
  });

  it('UT-RPT-07 answers with nothing for a period with no usage', async () => {
    const days = await daysOfPeriod(reads, tenant, new Date('2026-06-01T00:00:00.000Z'));

    expect(days).toEqual([]);
  });
});

async function givenTenant(client: DatabaseClient, email: string): Promise<string> {
  const created = await client.query(
    "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
    [`Days ${email}`, email.replace(/[^a-z0-9]+/g, '-')],
  );
  const id = String(created.rows[0]?.['id']);

  await client.query(
    `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
     VALUES ($1, 'free', 'active', $2, $3)`,
    [id, PERIOD_START, PERIOD_END],
  );
  await client.query(
    `INSERT INTO users (tenant_id, email, password_hash, role)
     VALUES ($1, $2, 'a-hash', 'owner')`,
    [id, email],
  );

  return id;
}

                                      
async function givenEvent(
  client: DatabaseClient,
  owner: string,
  key: string,
  createdAt: string,
  quantity: number,
  costNano: number,
): Promise<void> {
  await client.query(
    `INSERT INTO usage_events (
       tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
       quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
       provider, pricing_version, created_at
     )
     VALUES ($1, $2, $3, 'api_call', 'api_call', $4, $5, $6, $7, null, '"{}"'::jsonb,
             'internal', 'v1', $8)`,
    [owner, key, `fingerprint-${key}`, quantity, costNano, PERIOD_START, PERIOD_END, createdAt],
  );
}
