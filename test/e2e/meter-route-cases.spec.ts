   
                                                        
  
                                                                                  
                                                                       
   

import { captureLogLines } from '../helpers/log-capture';
import { parseLogLines } from '../helpers/log-capture';
import { waitForEventLines } from '../helpers/log-capture';
import type request from 'supertest';
import type { MeterBody, FailureBody } from './meter-route-fixtures';
import {
  startFixture,
  stopFixture,
  session,
  meter,
  eventsOf,
  committedCalls,
} from './meter-route-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('E2E-JRN-01 meters a first call and reports it field for field', async () => {
  const response = await meter('order-9f2c', { metadata: { order: '9f2c' } });
  const body = response.body as MeterBody;

  console.log('the answer to the first call', body);

  expect(response.status).toBe(201);
  expect(response.headers['content-type']).toMatch(/application\/json/);
  expect(body.usageEvent.dimension).toBe('api_call');
  expect(body.usageEvent.quantity).toBe(1);
  expect(body.usageEvent.costNano).toBe(2000000);
  expect(body.usageEvent.costUsd).toBe('0.002000');
  expect(body.usageEvent.idempotencyKey).toBe('order-9f2c');
  expect(body.usageEvent.periodStart).toBe(session.subscription.currentPeriodStart);
  expect(body.usageEvent.periodEnd).toBe(session.subscription.currentPeriodEnd);
  expect(body.usageEvent.id).toEqual(expect.any(String));
  expect(body.usageEvent.createdAt).toEqual(expect.any(String));
  expect(body.usage.apiCall).toEqual({
    used: 1,
    limit: 1000,
    remaining: 999,
    costNano: 2000000,
    costUsd: '0.002000',
  });
  expect(body.usage.aiToken).toEqual({
    used: 0,
    limit: 100000,
    remaining: 100000,
    costNano: 0,
    costUsd: '0.000000',
  });

  const events = await eventsOf(session.tenant.id);
  expect(events).toHaveLength(1);
  expect(events[0]?.['idempotency_key']).toBe('order-9f2c');
});

it('E2E-JRN-02 repeats the same request and answers it again, byte for byte', async () => {
  const before = await committedCalls(session.tenant.id);

  const first = await meter('order-9f2c', { metadata: { order: '9f2c' } });
  const second = await meter('order-9f2c', { metadata: { order: '9f2c' } });

  expect(first.status).toBe(201);
  expect(second.status).toBe(201);
  expect(second.text).toBe(first.text);

  expect(await eventsOf(session.tenant.id)).toHaveLength(1);
  expect(await committedCalls(session.tenant.id)).toBe(before);
});

it('E2E-JRN-03 refuses a key reused for a different request and changes nothing', async () => {
  const before = await committedCalls(session.tenant.id);
  const stored = await eventsOf(session.tenant.id);

  const response = await meter('order-9f2c', { metadata: { order: 'another' } });
  const body = response.body as FailureBody;

  console.log('the answer to the reused key', body);

  expect(response.status).toBe(409);
  expect(body.error.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
  expect(body.error.requestId).toBe(response.headers['x-request-id']);

  expect(await eventsOf(session.tenant.id)).toEqual(stored);
  expect(await committedCalls(session.tenant.id)).toBe(before);
});

it('E2E-JRN-04 refuses a call without a key, creates nothing, and lets it be made again', async () => {
  const before = await eventsOf(session.tenant.id);

  const refused = await meter(undefined, { metadata: { order: '9f2d' } });
  const body = refused.body as FailureBody;

  console.log('the answer to the call without a key', body);

  expect(refused.status).toBe(400);
  expect(body.error.code).toBe('MISSING_IDEMPOTENCY_KEY');
  expect(body.error.details?.fields?.map((field) => field.field)).toEqual(['Idempotency-Key']);
  expect(await eventsOf(session.tenant.id)).toEqual(before);

  const accepted = await meter('order-9f2d', { metadata: { order: '9f2d' } });
  expect(accepted.status).toBe(201);
  expect(await eventsOf(session.tenant.id)).toHaveLength(before.length + 1);
});

it('refuses a body the route does not accept, and names the field', async () => {
  const many = Object.fromEntries(
    Array.from({ length: 17 }, (_unused, index) => [`key-${index}`, index]),
  );

  const attempts: readonly {
    readonly label: string;
    readonly body: object;
    readonly field: string;
  }[] = [
    { label: 'a body that is not an object', body: [1, 2], field: 'body' },
    { label: 'a metadata that is not an object', body: { metadata: 'nope' }, field: 'metadata' },
    { label: 'a metadata with too many keys', body: { metadata: many }, field: 'metadata' },
    {
      label: 'a field the payload does not declare',
      body: { unexpected: true },
      field: 'unexpected',
    },
  ];

  const before = await eventsOf(session.tenant.id);

  for (const attempt of attempts) {
    const response = await meter(`refused-${attempt.label}`, attempt.body);
    const body = response.body as FailureBody;

    console.log(`the answer to ${attempt.label}`, body);

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details?.fields?.map((field) => field.field)).toContain(attempt.field);
  }

  expect(await eventsOf(session.tenant.id)).toEqual(before);
});

it('ties the response, the header and the log line to one request identifier', async () => {
  const capture = captureLogLines();
  let refused: request.Response;
  try {
    refused = await meter('order-9f2c', { metadata: { order: 'another' } });
    await waitForEventLines(capture, 'http.request', 1);
  } finally {
    capture.restore();
  }

  const body = refused.body as FailureBody;
  const lines = parseLogLines(capture.lines).filter((line) => line.event === 'http.request');

  expect(body.error.requestId).toBe(refused.headers['x-request-id']);
  expect(lines).toHaveLength(1);
  expect(lines[0]?.['requestId']).toBe(body.error.requestId);
  expect(lines[0]?.['route']).toBe('/v1/meter');
  expect(lines[0]?.['method']).toBe('POST');
  expect(lines[0]?.['status']).toBe(409);
  expect(lines[0]?.['idempotencyKey']).toBe('order-9f2c');
  expect(JSON.stringify(lines[0])).not.toContain('Bearer');
  expect(JSON.stringify(lines[0])).not.toContain(session.accessToken);
});
