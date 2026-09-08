   
                                                         
  
                                                                                  
                                                                       
   

import request from 'supertest';
import { SIGNING_SECRET, PAYLOAD, claimsOf } from './registration-fixtures';
import type { RegistrationBody, FailureBody } from './registration-fixtures';
import { startFixture, stopFixture, server, application } from './registration-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('binds the user and the subscription to the created tenant', async () => {
  const response = await request(server)
    .post('/v1/auth/register')
    .send({ ...PAYLOAD, email: 'grace@example.com' });
  const body = response.body as RegistrationBody;

  const rows = await application.query(
    `SELECT
       (SELECT tenant_id FROM users WHERE email = $1) AS user_tenant,
       (SELECT tenant_id FROM subscriptions WHERE tenant_id = $2) AS subscription_tenant,
       (SELECT plan_code FROM subscriptions WHERE tenant_id = $2) AS plan_code,
       (SELECT status FROM subscriptions WHERE tenant_id = $2) AS status,
       (SELECT password_hash FROM users WHERE email = $1) AS credential`,
    ['grace@example.com', body.tenant.id],
  );
  const row = rows.rows[0] as Record<string, unknown>;

  console.log('the created rows', row);

  expect(row['user_tenant']).toBe(body.tenant.id);
  expect(row['subscription_tenant']).toBe(body.tenant.id);
  expect(row['plan_code']).toBe('free');
  expect(row['status']).toBe('active');
  expect(String(row['credential'])).toMatch(/^\$argon2id\$v=19\$m=19456,p=1,t=2\$/);
  expect(String(row['credential'])).not.toContain(PAYLOAD.password);
});

it('issues a token that names the created user, the created tenant, and the role', async () => {
  const response = await request(server)
    .post('/v1/auth/register')
    .send({ ...PAYLOAD, email: 'linus@example.com' });
  const body = response.body as RegistrationBody;

  const claims = claimsOf(body.accessToken, SIGNING_SECRET);

  expect(claims['sub']).toBe(body.user.id);
  expect(claims['tid']).toBe(body.tenant.id);
  expect(claims['role']).toBe('owner');
  expect(Number(claims['exp']) - Number(claims['iat'])).toBe(86_400);
});

it('refuses an invalid payload, names every offending field, and writes nothing', async () => {
  const before = await application.query('SELECT (SELECT count(*)::int FROM tenants) AS tenants');

  const response = await request(server)
    .post('/v1/auth/register')
    .send({ email: 'not-an-address', password: 'short', tenantName: 'a' });
  const body = response.body as FailureBody;

  console.log('the refusal', body);

  expect(response.status).toBe(400);
  expect(body.error.code).toBe('VALIDATION_ERROR');
  expect(body.error.requestId).toBeTruthy();
  expect(body.error.details?.fields?.map((field) => field.field)).toEqual([
    'email',
    'password',
    'tenantName',
  ]);

  const after = await application.query('SELECT (SELECT count(*)::int FROM tenants) AS tenants');
  expect(after.rows[0]?.['tenants']).toBe(before.rows[0]?.['tenants']);
});

it('refuses an undeclared property and names it', async () => {
  const response = await request(server)
    .post('/v1/auth/register')
    .send({ ...PAYLOAD, email: 'mallory@example.com', slug: 'chosen-by-the-caller' });
  const body = response.body as FailureBody;

  expect(response.status).toBe(400);
  expect(body.error.details?.fields?.map((field) => field.field)).toContain('slug');

  const rows = await application.query(
    "SELECT count(*)::int AS total FROM tenants WHERE slug = 'chosen-by-the-caller'",
  );
  expect(rows.rows[0]?.['total']).toBe(0);
});

it('matches an address without regard to case', async () => {
  await request(server)
    .post('/v1/auth/register')
    .send({ ...PAYLOAD, email: 'case@example.com' });

  const response = await request(server)
    .post('/v1/auth/register')
    .send({ ...PAYLOAD, email: 'CASE@example.com' });
  const body = response.body as FailureBody;

  expect(response.status).toBe(409);
  expect(body.error.code).toBe('USER_EXISTS');

  const rows = await application.query("SELECT email FROM users WHERE email = 'case@example.com'");
  expect(rows.rows[0]?.['email']).toBe('case@example.com');
});

it('creates a tenant from a taken display name, with the collision suffix', async () => {
  const first = await request(server)
    .post('/v1/auth/register')
    .send({ ...PAYLOAD, email: 'first@example.com', tenantName: 'Taken Name' });
  const firstBody = first.body as RegistrationBody;

  const second = await request(server)
    .post('/v1/auth/register')
    .send({ ...PAYLOAD, email: 'second@example.com', tenantName: 'Taken Name' });
  const secondBody = second.body as RegistrationBody;

  expect(second.status).toBe(201);
  expect(firstBody.tenant.slug).toBe('taken-name');
  expect(secondBody.tenant.slug).toBe('taken-name-2');
  expect(secondBody.tenant.id).not.toBe(firstBody.tenant.id);

  const existing = await application.query('SELECT name, slug FROM tenants WHERE id = $1', [
    firstBody.tenant.id,
  ]);
  expect(existing.rows[0]?.['slug']).toBe('taken-name');
});

it('leaves no row behind when the subscription write fails', async () => {
                                                                                             
                                                                             
  await application.query('DELETE FROM subscriptions');
  await application.query("DELETE FROM plans WHERE code = 'free'");

  const before = await application.query(
    `SELECT
       (SELECT count(*)::int FROM tenants) AS tenants,
       (SELECT count(*)::int FROM users) AS users,
       (SELECT count(*)::int FROM subscriptions) AS subscriptions`,
  );

  const response = await request(server)
    .post('/v1/auth/register')
    .send({ ...PAYLOAD, email: 'rollback@example.com' });
  const body = response.body as FailureBody;

  console.log('the rolled-back registration', body);

  expect(response.status).toBe(500);
  expect(body.error.code).toBe('INTERNAL_ERROR');
  expect(response.text).not.toContain('plans');
  expect(response.text).not.toContain('foreign key');

  const after = await application.query(
    `SELECT
       (SELECT count(*)::int FROM tenants) AS tenants,
       (SELECT count(*)::int FROM users) AS users,
       (SELECT count(*)::int FROM subscriptions) AS subscriptions`,
  );

  console.log('the rows after the rollback', after.rows[0]);

  expect(after.rows[0]?.['tenants']).toBe(before.rows[0]?.['tenants']);
  expect(after.rows[0]?.['users']).toBe(before.rows[0]?.['users']);
  expect(after.rows[0]?.['subscriptions']).toBe(before.rows[0]?.['subscriptions']);
});

it('still answers its health endpoints', async () => {
  const liveness = await request(server).get('/health');
  const readiness = await request(server).get('/health/ready');

  expect(liveness.status).toBe(200);
  expect(readiness.status).toBe(200);
});
