import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import type { ErrorResponseBody } from '../../src/errors/catalogue';
import { captureLogLines, waitForLogLines } from '../helpers/log-capture';

const SAFE_IDENTIFIER = '01J9Z3K7QW8E2M4N6P8R0S2T4V';

describe('the running service', () => {
  let app: INestApplication;
  let server: Server;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    server = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers a failing request with the identifier in the header, the log line and the body', async () => {
    const capture = captureLogLines();

    const response = await request(server)
      .get('/no-such-route')
      .set('X-Request-Id', SAFE_IDENTIFIER);
    const lines = await waitForLogLines(capture, 1);
    capture.restore();
    const body = response.body as ErrorResponseBody;

    expect(response.status).toBe(404);
    expect(response.headers['x-request-id']).toBe(SAFE_IDENTIFIER);
    expect(body.error.requestId).toBe(SAFE_IDENTIFIER);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.['requestId']).toBe(SAFE_IDENTIFIER);
    expect(lines[0]?.['event']).toBe('http.request');
    expect(lines[0]?.['level']).toBe('info');
    expect(lines[0]?.['method']).toBe('GET');
    expect(lines[0]?.['status']).toBe(404);
  });

  it('replaces an unsafe identifier and writes it nowhere', async () => {
    const capture = captureLogLines();

    const response = await request(server).get('/no-such-route').set('X-Request-Id', 'not-safe!');
    const lines = await waitForLogLines(capture, 1);
    capture.restore();
    const body = response.body as ErrorResponseBody;

    const written = [
      JSON.stringify(response.headers),
      JSON.stringify(response.body),
      capture.lines.join(''),
    ].join('');

    expect(response.headers['x-request-id']).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(body.error.requestId).toBe(response.headers['x-request-id']);
    expect(lines[0]?.['requestId']).toBe(response.headers['x-request-id']);
    expect(written).not.toContain('not-safe!');
  });

  it('keeps a credential out of the log line and out of the response', async () => {
    const capture = captureLogLines();

    const response = await request(server)
      .post('/no-such-route')
      .set('Authorization', 'Bearer a-bearer-credential')
      .send({
        password: 'a-password',
        apiKey: 'an-api-key',
        providerPayload: 'a-raw-provider-payload',
      });
    const lines = await waitForLogLines(capture, 1);
    capture.restore();

    const written = [JSON.stringify(response.body), capture.lines.join('')].join('');

    expect(written).not.toContain('a-bearer-credential');
    expect(written).not.toContain('a-password');
    expect(written).not.toContain('an-api-key');
    expect(written).not.toContain('a-raw-provider-payload');
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toHaveProperty('body');
  });
});
