   
                                                         
  
                                                                                  
                                                                       
   

import request from 'supertest';
import { PAYLOAD } from './registration-fixtures';
import type { RegistrationBody } from './registration-fixtures';
import { startFixture, stopFixture, server, application } from './registration-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-IDN-03 creates one tenant, one owner user, and one base subscription', async () => {
  const response = await request(server)
    .post('/v1/auth/register')
    .send({ ...PAYLOAD, email: 'ada@example.com' });
  const body = response.body as RegistrationBody;

  console.log('the registration answer', body);

  expect(response.status).toBe(201);
  expect(body.tokenType).toBe('Bearer');
  expect(body.expiresIn).toBe(86_400);
  expect(body.user.email).toBe('ada@example.com');
  expect(body.user.role).toBe('owner');
  expect(body.tenant.name).toBe('Ada Analytics');
  expect(body.tenant.slug).toBe('ada-analytics');
  expect(body.subscription.planCode).toBe('free');
  expect(body.subscription.status).toBe('active');
  expect(response.headers['x-request-id']).toBeTruthy();

  const rows = await application.query(
    `SELECT
       (SELECT count(*)::int FROM tenants) AS tenants,
       (SELECT count(*)::int FROM users) AS users,
       (SELECT count(*)::int FROM subscriptions) AS subscriptions`,
  );

  console.log('the three rows', rows.rows[0]);

  expect(rows.rows[0]?.['tenants']).toBe(1);
  expect(rows.rows[0]?.['users']).toBe(1);
  expect(rows.rows[0]?.['subscriptions']).toBe(1);
});
