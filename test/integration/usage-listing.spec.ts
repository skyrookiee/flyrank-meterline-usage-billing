import type { Server } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { startService } from '../../src/bootstrap';
import type { RunningService } from '../../src/bootstrap';
import { DatabaseClient } from '../../src/database/database-client';
import { MigrationRunner } from '../../src/database/migration-runner';
import { readMigrations } from '../../src/database/migrations';
import { ReadLayer } from '../../src/database/read-layer';
import { AccessTokenService } from '../../src/identity/access-token';
import { LISTING_COLUMNS } from '../../src/metering/usage-listing';
import { reserveFreePort } from '../helpers/app-process';
import { startTestDatabase } from '../helpers/postgres';
import type { TestDatabase } from '../helpers/postgres';

   
                                                          
  
                                                                                             
                                                                                               
                                 
   

const SIGNING_SECRET = 'meterline-test-signing-secret-value-0001';
const OTHER_SECRET = 'meterline-test-signing-secret-value-9999';
const LIFETIME = 86_400;
const projectRoot = join(__dirname, '..', '..');
const MIGRATIONS = join(projectRoot, 'db', 'migrations');

const PERIOD_START = new Date('2026-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2026-11-01T00:00:00.000Z');

const BASE = new Date('2026-10-12T09:00:00.000Z');
const MINUTE = 60_000;

interface ListingItem {
  readonly id: string;
  readonly dimension: string;
  readonly quantity: number;
  readonly costNano: number;
  readonly costUsd: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly idempotencyKey: string;
  readonly createdAt: string;
}

interface ListingBody {
  readonly items: readonly ListingItem[];
  readonly nextCursor?: string;
  readonly hasMore: boolean;
}

interface FailureBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: {
      readonly fields?: readonly { readonly field: string; readonly reason: string }[];
    };
  };
}

class TestClock {
  constructor(private instant: Date) {}

  now(): Date {
    return this.instant;
  }
}

describe('the usage event listing', () => {
  let service: RunningService;
  let server: Server;
  let database: TestDatabase;
  let application: DatabaseClient;
  let reads: ReadLayer;
  let tenants = 0;

  beforeAll(async () => {
    database = startTestDatabase();
    application = new DatabaseClient({
      url: database.url,
      maxConnections: 8,
      statementTimeoutMs: 30_000,
    });
    await new MigrationRunner(application, readMigrations(MIGRATIONS)).apply();

    const port = await reserveFreePort();
    service = await startService({
      env: {
        JWT_SECRET: SIGNING_SECRET,
        STRIPE_PROTOCOL: 'http',
        STRIPE_HOST: 'localhost',
        STRIPE_PORT: '9100',
        STRIPE_SECRET_KEY: 'meterline-test-payment-key-value-0001',
        STRIPE_WEBHOOK_SECRET: 'meterline-test-webhook-secret-value-0001',
        STRIPE_PLAN_PRICE_ID_PRO: 'price_local_plan_pro',
        PUBLIC_BASE_URL: 'http://localhost:3200',
        PORT: String(port),
        NODE_ENV: 'test',
        DATABASE_URL: database.url,
        DATABASE_STATEMENT_TIMEOUT_MS: '15000',
        MIGRATIONS_DIR: MIGRATIONS,
      },
      exit: jest.fn(),
    });
    server = service.app.getHttpServer() as Server;
    reads = service.app.get(ReadLayer);
  }, 600_000);

  afterAll(async () => {
    await service?.app.close().catch(() => undefined);
    await application?.close().catch(() => undefined);
    database?.stop();
  });

  it('IT-MTR-07 pages through the events without repeating one or skipping one', async () => {
    const owner = await createTenant('Listing Co');
    await recordEvents(owner, 'listing', 7, BASE);
    const token = tokenFor(owner);

    const all = await list(token, 'limit=100');
    const everything = all.body as ListingBody;

    expect(all.status).toBe(200);
    expect(everything.items).toHaveLength(7);
    expect(everything.hasMore).toBe(false);
    expect(everything.nextCursor).toBeUndefined();

    const stamps = everything.items.map((item) => item.createdAt);
    expect(stamps).toEqual([...stamps].sort().reverse());

    const seen: string[] = [];
    const pages: string[][] = [];
    let cursor: string | undefined;
    do {
      const query =
        cursor === undefined ? 'limit=2' : `limit=2&cursor=${encodeURIComponent(cursor)}`;
      const page = await list(token, query);
      const body = page.body as ListingBody;

      expect(page.status).toBe(200);
      expect(body.items.length).toBeLessThanOrEqual(2);
      pages.push(body.items.map((item) => item.id));
      seen.push(...body.items.map((item) => item.id));
      cursor = body.nextCursor;
    } while (cursor !== undefined);

    console.log('the pages, side by side', JSON.stringify(pages));

    expect(pages).toHaveLength(4);
    expect(seen).toEqual(everything.items.map((item) => item.id));
    expect(new Set(seen).size).toBe(7);
  });

  it('a row written between two page requests does not move the boundary', async () => {
    const owner = await createTenant('Boundary Co');
    const recorded = await recordEvents(owner, 'boundary', 5, BASE);
    const token = tokenFor(owner);

    const firstPage = (await list(token, 'limit=2')).body as ListingBody;
    const seenFirst = firstPage.items.map((item) => item.id);
    expect(firstPage.nextCursor).toBeDefined();

                                                                                  
    const inserted = await recordEvent(
      owner,
      'boundary-inserted',
      new Date(BASE.getTime() + 2.5 * MINUTE),
    );

    const secondPage = (
      await list(token, `limit=2&cursor=${encodeURIComponent(firstPage.nextCursor ?? '')}`)
    ).body as ListingBody;
    const seenSecond = secondPage.items.map((item) => item.id);

    console.log(
      'the pages around the row written between them',
      JSON.stringify([seenFirst, seenSecond]),
    );

    expect(secondPage.items[0]?.id).toBe(inserted);
    for (const id of seenFirst) {
      expect(seenSecond).not.toContain(id);
    }

    const walked: string[] = [];
    let cursor: string | undefined;
    do {
      const query =
        cursor === undefined ? 'limit=2' : `limit=2&cursor=${encodeURIComponent(cursor)}`;
      const page = (await list(token, query)).body as ListingBody;
      walked.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor;
    } while (cursor !== undefined);

    expect(walked).toEqual([
      recorded[4],
      recorded[3],
      inserted,
      recorded[2],
      recorded[1],
      recorded[0],
    ]);
    expect(new Set(walked).size).toBe(6);
  });

  it("IT-MTR-08 keeps one tenant's rows out of another tenant's listing", async () => {
    const first = await createTenant('Scope One');
    const second = await createTenant('Scope Two');
    await recordEvents(first, 'scope-one', 3, new Date(BASE.getTime() + 10 * MINUTE));
    await recordEvents(second, 'scope-two', 2, new Date(BASE.getTime() + MINUTE));

    const firstToken = tokenFor(first);
    const secondToken = tokenFor(second);

    const firstPage = (await list(firstToken, 'limit=100')).body as ListingBody;
    const secondPage = (await list(secondToken, 'limit=100')).body as ListingBody;

    expect(firstPage.items).toHaveLength(3);
    expect(secondPage.items).toHaveLength(2);

    const secondIds = secondPage.items.map((item) => item.id);
    for (const item of firstPage.items) {
      expect(secondIds).not.toContain(item.id);
    }

    const cursor = (await list(firstToken, 'limit=1')).body as ListingBody;
    expect(cursor.nextCursor).toBeDefined();

    const crossed = await list(
      secondToken,
      `limit=100&cursor=${encodeURIComponent(cursor.nextCursor ?? '')}`,
    );
    const crossedBody = crossed.body as ListingBody;

    console.log("the second tenant's listing with the first tenant's cursor", crossedBody);

    expect(crossed.status).toBe(200);
    for (const item of crossedBody.items) {
      expect(secondIds).toContain(item.id);
    }

    const text = JSON.stringify(crossedBody);
    for (const item of firstPage.items) {
      expect(text).not.toContain(item.id);
      expect(text).not.toContain(item.idempotencyKey);
    }
  });

  it('honours the page size it is given and refuses the ones it must not', async () => {
    const owner = await createTenant('Limit Co');
    await recordEvents(owner, 'limit', 30, BASE);
    const token = tokenFor(owner);

    const absent = (await list(token)).body as ListingBody;
    expect(absent.items).toHaveLength(25);
    expect(absent.hasMore).toBe(true);
    expect(absent.nextCursor).toBeDefined();

    expect(((await list(token, 'limit=1')).body as ListingBody).items).toHaveLength(1);
    expect(((await list(token, 'limit=100')).body as ListingBody).items).toHaveLength(30);

    for (const bad of ['0', '101', 'abc', '1.5', '-1', '']) {
      const refused = await list(token, `limit=${bad}`);
      const body = refused.body as FailureBody;

      console.log(`the answer to a limit of ${bad}`, body);

      expect(refused.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.details?.fields?.map((field) => field.field)).toContain('limit');
    }
  });

  it('refuses a cursor it cannot use, and discloses nothing', async () => {
    const owner = await createTenant('Cursor Co');
    await recordEvents(owner, 'cursor', 3, BASE);
    const token = tokenFor(owner);

    const broken = [
      'not a cursor at all',
      Buffer.from('{"createdAt":"2026-10-12T09:00:00.000Z"}', 'utf8').toString('base64url'),
      Buffer.from('{"id":"22222222-2222-4222-8222-222222222222"}', 'utf8').toString('base64url'),
      Buffer.from(
        '{"createdAt":"not an instant","id":"22222222-2222-4222-8222-222222222222"}',
        'utf8',
      ).toString('base64url'),
      Buffer.from(
        '{"createdAt":"2026-10-12T09:00:00.000Z","id":"not an identifier"}',
        'utf8',
      ).toString('base64url'),
    ];

    for (const bad of broken) {
      const refused = await list(token, `cursor=${encodeURIComponent(bad)}`);
      const body = refused.body as FailureBody;

      console.log('the answer to a cursor the service cannot use', body);

      expect(refused.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.details?.fields?.map((field) => field.field)).toContain('cursor');
      expect(JSON.stringify(body)).not.toContain('2026-10-12');
    }
  });

  it('refuses every bad token alike and discloses nothing', async () => {
    const owner = await createTenant('Unread Co');
    await recordEvents(owner, 'unread', 2, BASE);
    const user = '11111111-1111-4111-8111-111111111111';

    const forged = new AccessTokenService(OTHER_SECRET, LIFETIME, new TestClock(new Date())).issue(
      user,
      owner,
      'owner',
    );
    const expired = new AccessTokenService(
      SIGNING_SECRET,
      LIFETIME,
      new TestClock(new Date(Date.now() - (LIFETIME + 60) * 1000)),
    ).issue(user, owner, 'owner');

    const attempts: readonly {
      readonly label: string;
      readonly headers: Record<string, string>;
    }[] = [
      { label: 'no token at all', headers: {} },
      { label: 'a malformed header', headers: { Authorization: 'Bearer' } },
      { label: 'a wrongly signed token', headers: { Authorization: `Bearer ${forged.token}` } },
      { label: 'an expired token', headers: { Authorization: `Bearer ${expired.token}` } },
    ];

    const answers: FailureBody[] = [];
    for (const attempt of attempts) {
      const response = await request(server).get('/v1/usage/events').set(attempt.headers);

      console.log(`the answer to ${attempt.label}`, response.body);

      expect(response.status).toBe(401);
      answers.push(response.body as FailureBody);
    }

    for (const answer of answers) {
      expect(answer.error.code).toBe('UNAUTHORIZED');
      expect(answer.error.message).toBe(answers[0]?.error.message);
    }
    expect(new Set(answers.map((answer) => answer.error.requestId)).size).toBe(4);
  });

  it("IT-RPT-08 reads one of the tenant's own events by identifier", async () => {
    const owner = await createTenant('Single Co');
    const recorded = await recordEvents(owner, 'single', 2, BASE);
    const token = tokenFor(owner);

    const found = await one(token, recorded[0] ?? '');
    const item = found.body as ListingItem;

    console.log('the event read by identifier', item);

    expect(found.status).toBe(200);
    expect(item.id).toBe(recorded[0]);
    expect(item.dimension).toBe('api_call');
    expect(item.quantity).toBe(1);
    expect(item.costNano).toBe(2000000);
    expect(item.costUsd).toBe('0.002000');
    expect(item.idempotencyKey).toBe('single-0');

                                                                                       
    const other = await createTenant('Single Other Co');
    await recordEvents(other, 'single-other', 1, BASE);
    const crossed = await one(tokenFor(other), recorded[0] ?? '');
    const crossedBody = crossed.body as FailureBody;

    console.log("the answer to another tenant's event identifier", crossedBody);

    expect(crossed.status).toBe(404);
    expect(crossedBody.error.code).toBe('NOT_FOUND');
    expect(JSON.stringify(crossedBody)).not.toContain('single-0');

                                                               
    const absent = await one(token, '33333333-3333-4333-8333-333333333333');
    expect(absent.status).toBe(404);
    expect((absent.body as FailureBody).error.code).toBe('NOT_FOUND');

                                                                   
    const malformed = await one(token, 'not-an-identifier');
    const malformedBody = malformed.body as FailureBody;

    console.log('the answer to a value that is not an identifier', malformedBody);

    expect(malformed.status).toBe(400);
    expect(malformedBody.error.code).toBe('VALIDATION_ERROR');
    expect(malformedBody.error.details?.fields?.map((field) => field.field)).toContain('eventId');

    const before = await countEvents(owner);
    await one(token, recorded[0] ?? '');
    expect(await countEvents(owner)).toBe(before);
  });

  it('takes the page with the index rather than with a sort', async () => {
    const owner = await createTenant('Plan Co');
    await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       SELECT $1, 'plan-' || series, 'fingerprint-plan-' || series, 'api_call', 'api_call', 1,
              2000000, $2, $3, null, '"{}"'::jsonb, 'internal', 'v1',
              $4::timestamptz + series * interval '1 minute'
       FROM generate_series(1, $5::int) AS series`,
      [owner, PERIOD_START, PERIOD_END, BASE, 2000],
    );
    await application.query('ANALYZE usage_events');

    const statement = reads.buildPageStatement(owner, 'usage_events', LISTING_COLUMNS, {
      orderColumn: 'created_at',
      tieColumn: 'id',
      after: { order: BASE, tie: '22222222-2222-4222-8222-222222222222' },
      limit: 3,
    });
    const plan = await application.query(`EXPLAIN ${statement.text}`, statement.values);
    const text = plan.rows.map((row) => String(row['QUERY PLAN'])).join('\n');

    console.log('the plan of the page query\n' + text);

    expect(text).toContain('usage_events_listing_idx');
    expect(text).not.toContain('Seq Scan');
  }, 120_000);

  it('reports a store it cannot reach without naming it', async () => {
    await service.database.close();

    const failed = await list(tokenFor(await createTenant('Gone Co')), 'limit=10');
    const body = failed.body as FailureBody;

    console.log('the answer when the store is gone', body);

    expect(failed.status).toBe(500);
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(body)).not.toContain('127.0.0.1');
    expect(JSON.stringify(body)).not.toContain('postgresql://');
    expect(JSON.stringify(body)).not.toContain('password');

    const readiness = await request(server).get('/health/ready');
    expect(readiness.status).toBe(503);
  });

                                                               
  function list(token: string, query?: string): request.Test {
    const call = request(server).get('/v1/usage/events');
    call.set('Authorization', `Bearer ${token}`);
    if (query !== undefined) {
      call.query(Object.fromEntries(new URLSearchParams(query)));
    }
    return call;
  }

                                                                           
  function one(token: string, eventId: string): request.Test {
    return request(server)
      .get(`/v1/usage/events/${eventId}`)
      .set('Authorization', `Bearer ${token}`);
  }

                                                 
  async function countEvents(owner: string): Promise<number> {
    const answer = await application.query(
      'SELECT count(*)::int AS total FROM usage_events WHERE tenant_id = $1',
      [owner],
    );
    return Number(answer.rows[0]?.['total']);
  }

                                                                                
  function tokenFor(tenantId: string): string {
    const issued = new AccessTokenService(
      SIGNING_SECRET,
      LIFETIME,
      new TestClock(new Date()),
    ).issue('11111111-1111-4111-8111-111111111111', tenantId, 'owner');
    return issued.token;
  }

  async function createTenant(name: string): Promise<string> {
    tenants += 1;
    const tenant = await application.query(
      "INSERT INTO tenants (name, slug, status) VALUES ($1, $2, 'active') RETURNING id",
      [name, `listing-${tenants}-${Date.now()}`],
    );
    const id = String(tenant.rows[0]?.['id']);
    await application.query(
      `INSERT INTO subscriptions (tenant_id, plan_code, status, current_period_start, current_period_end)
       VALUES ($1, 'free', 'active', $2, $3)`,
      [id, PERIOD_START, PERIOD_END],
    );
    return id;
  }

                                                           
  async function recordEvents(
    owner: string,
    prefix: string,
    count: number,
    from: Date,
  ): Promise<string[]> {
    const identifiers: string[] = [];
    for (let index = 0; index < count; index += 1) {
      identifiers.push(
        await recordEvent(owner, `${prefix}-${index}`, new Date(from.getTime() + index * MINUTE)),
      );
    }
    return identifiers;
  }

  async function recordEvent(owner: string, key: string, createdAt: Date): Promise<string> {
    const written = await application.query(
      `INSERT INTO usage_events (
         tenant_id, idempotency_key, request_fingerprint, usage_dimension, usage_type,
         quantity, cost_nano, period_start, period_end, usage_detail, response_snapshot,
         provider, pricing_version, created_at
       )
       VALUES ($1, $2, $3, 'api_call', 'api_call', 1, 2000000, $4, $5, null,
               '"{}"'::jsonb, 'internal', 'v1', $6)
       RETURNING id`,
      [owner, key, `fingerprint-${key}`, PERIOD_START, PERIOD_END, createdAt],
    );
    return String(written.rows[0]?.['id']);
  }
});
