   
                                                         
  
                                                                                  
                                                                       
   

import request from 'supertest';
import { PAYLOAD } from './registration-fixtures';
import type { RegistrationBody, FailureBody } from './registration-fixtures';
import { startFixture, stopFixture, server, application } from './registration-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-IDN-04 refuses a duplicate address and discloses nothing about the existing user', async () => {
  const first = await request(server)
    .post('/v1/auth/register')
    .send({ ...PAYLOAD, email: 'duplicate@example.com' });
  const firstBody = first.body as RegistrationBody;

  const before = await application.query(
    "SELECT password_hash FROM users WHERE email = 'duplicate@example.com'",
  );

  const response = await request(server)
    .post('/v1/auth/register')
    .send({ ...PAYLOAD, email: 'duplicate@example.com', tenantName: 'Another Name' });
  const body = response.body as FailureBody;

  console.log('the duplicate refusal', body);

  expect(response.status).toBe(409);
  expect(body.error.code).toBe('USER_EXISTS');
  expect(body.error.message).toBe('That address is already registered.');
  expect(response.text).not.toContain(firstBody.tenant.id);
  expect(response.text).not.toContain(firstBody.user.id);
  expect(response.text).not.toContain(firstBody.tenant.name);
  expect(response.text).not.toContain('argon2');
  expect(response.text).not.toContain('19456');

  const after = await application.query(
    "SELECT password_hash FROM users WHERE email = 'duplicate@example.com'",
  );
  expect(after.rows[0]?.['password_hash']).toBe(before.rows[0]?.['password_hash']);
});
