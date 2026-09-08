   
                                                          
  
                                                                                  
                                                                       
   

import { AccessTokenService } from '../../src/identity/access-token';
import { LISTING_COLUMNS } from '../../src/metering/usage-listing';
import request from 'supertest';
import {
  SIGNING_SECRET,
  OTHER_SECRET,
  LIFETIME,
  PERIOD_START,
  PERIOD_END,
  BASE,
  TestClock,
} from './usage-listing-fixtures';
import type { ListingItem, FailureBody } from './usage-listing-fixtures';
import {
  startFixture,
  stopFixture,
  service,
  server,
  application,
  reads,
  list,
  one,
  countEvents,
  tokenFor,
  createTenant,
  recordEvents,
} from './usage-listing-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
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
