   
                                                         
  
                                                                                  
                                                                       
   

import { AccessTokenService } from '../../src/identity/access-token';
import request from 'supertest';
import { SIGNING_SECRET, OTHER_SECRET, LIFETIME, TestClock } from './usage-report-fixtures';
import type { ReportBody, FailureBody } from './usage-report-fixtures';
import {
  startFixture,
  stopFixture,
  server,
  first,
  second,
  over,
  counts,
} from './usage-report-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('E2E-RPT-01 serves the figures the ledger holds', async () => {
  const metered = await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${first.accessToken}`)
    .set('Idempotency-Key', 'report-e2e-0001')
    .send({ metadata: { order: 'report' } });
  const response = await request(server)
    .get('/v1/usage')
    .set('Authorization', `Bearer ${first.accessToken}`);
  const body = response.body as ReportBody;

  console.log('the report of a tenant with one recorded call', body);

  expect(metered.status).toBe(201);
  expect(response.status).toBe(200);

  expect(body.plan.code).toBe('free');
  expect(body.plan.name).toBe('Free');
  expect(Date.parse(body.period.start)).toBeLessThan(Date.parse(body.period.end));

  expect(body.dimensions.apiCall.used).toBe(1);
  expect(body.dimensions.apiCall.limit).toBe(1000);
  expect(body.dimensions.apiCall.remaining).toBe(999);
  expect(body.dimensions.apiCall.costNano).toBe(2_000_000);
  expect(body.dimensions.apiCall.costUsd).toBe('0.002000');

  expect(body.dimensions.aiToken.used).toBe(0);
  expect(body.dimensions.aiToken.limit).toBe(100_000);
  expect(body.dimensions.aiToken.remaining).toBe(100_000);
  expect(body.dimensions.aiToken.costNano).toBe(0);
  expect(body.dimensions.aiToken.costUsd).toBe('0.000000');

  expect(body.totalCostNano).toBe(2_000_000);
  expect(body.totalCostUsd).toBe('0.002000');

  expect(body.aiCostBudget.limitNano).toBe(500_000_000);
  expect(body.aiCostBudget.usedNano).toBe(0);
  expect(body.aiCostBudget.remainingNano).toBe(500_000_000);

  expect(Date.parse(body.generatedAt)).not.toBeNaN();
});

it('E2E-RPT-01 refuses a malformed period and does not find an unknown one', async () => {
  const malformed = await request(server)
    .get('/v1/usage?period=last%20month')
    .set('Authorization', `Bearer ${first.accessToken}`);
  const unknown = await request(server)
    .get('/v1/usage?period=2020-01-01T00%3A00%3A00.000Z')
    .set('Authorization', `Bearer ${first.accessToken}`);

  const malformedBody = malformed.body as FailureBody;
  const unknownBody = unknown.body as FailureBody;

  console.log('the answer to a malformed period', malformedBody);
  console.log('the answer to an unknown period', unknownBody);

  expect(malformed.status).toBe(400);
  expect(malformedBody.error.code).toBe('VALIDATION_ERROR');
  expect(malformedBody.error.details?.fields?.map((field) => field.field)).toContain('period');

  expect(unknown.status).toBe(404);
  expect(unknownBody.error.code).toBe('NOT_FOUND');
  expect(JSON.stringify(unknownBody)).not.toContain('usage');
});

it('E2E-RPT-02 serves the report to the calling tenant only', async () => {
  await request(server)
    .post('/v1/meter')
    .set('Authorization', `Bearer ${second.accessToken}`)
    .set('Idempotency-Key', 'report-e2e-0002')
    .send({ metadata: { order: 'other' } });

  const response = await request(server)
    .get(`/v1/usage?tenantId=${second.tenant.id}`)
    .set('Authorization', `Bearer ${first.accessToken}`);
  const body = response.body as ReportBody;

  console.log('the report of the first tenant, asked for with the second tenant', body);

  expect(response.status).toBe(200);
  expect(body.dimensions.apiCall.used).toBe(1);
  expect(body.totalCostNano).toBe(2_000_000);

  const text = response.text;
  expect(text).not.toContain(second.tenant.id);
  expect(text).not.toContain('report-e2e-0002');
});

it('E2E-RPT-04 answers a tenant that has used too much', async () => {
  const response = await request(server)
    .get('/v1/usage')
    .set('Authorization', `Bearer ${over.accessToken}`);
  const body = response.body as ReportBody;

  console.log('the report of a tenant over its allowance', body);

  expect(response.status).toBe(200);
  expect(response.status).not.toBe(402);
  expect(response.status).not.toBe(429);

  expect(body.dimensions.apiCall.used).toBe(2000);
  expect(body.dimensions.apiCall.limit).toBe(1000);
  expect(body.dimensions.apiCall.remaining).toBe(-1000);
  expect(body.totalCostNano).toBe(4_000_000_000);
});

it('refuses every bad token alike and discloses nothing', async () => {
  const forged = new AccessTokenService(OTHER_SECRET, LIFETIME, new TestClock(new Date())).issue(
    '11111111-1111-4111-8111-111111111111',
    first.tenant.id,
    'owner',
  );
  const expired = new AccessTokenService(
    SIGNING_SECRET,
    LIFETIME,
    new TestClock(new Date(Date.now() - (LIFETIME + 60) * 1000)),
  ).issue('11111111-1111-4111-8111-111111111111', first.tenant.id, 'owner');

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
    const response = await request(server).get('/v1/usage').set(attempt.headers);
    const body = response.body as FailureBody;

    console.log(`the answer to ${attempt.label}`, body);

    expect(response.status).toBe(401);
    answers.push(body);
  }

  for (const answer of answers) {
    expect(answer.error.code).toBe('UNAUTHORIZED');
    expect(answer.error.message).toBe(answers[0]?.error.message);
  }
  expect(new Set(answers.map((answer) => answer.error.requestId)).size).toBe(4);
});

it('writes nothing when it serves the report', async () => {
  const before = await counts();

  await request(server).get('/v1/usage').set('Authorization', `Bearer ${first.accessToken}`);

  expect(await counts()).toEqual(before);
});
