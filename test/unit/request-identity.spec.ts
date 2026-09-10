import { NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import { ErrorContractFilter } from '../../src/errors/error-contract.filter';
import type { ErrorResponseBody } from '../../src/errors/catalogue';
import { ServiceState } from '../../src/health/service-state';
import { REQUEST_ID_HEADER } from '../../src/http/request-context';
import { RequestIdMiddleware } from '../../src/http/request-id.middleware';
import { Metrics } from '../../src/observability/metrics';
import {
  acceptRequestId,
  generateRequestId,
  isSafeRequestId,
  REQUEST_ID_ALPHABET,
  REQUEST_ID_LENGTH,
} from '../../src/http/request-id';
import { FakeResponse, fakeRequest, hostFor } from '../helpers/fake-http';
import { captureLogLines, parseLogLines } from '../helpers/log-capture';

const SAFE_IDENTIFIER = '01J9Z3K7QW8E2M4N6P8R0S2T4V';

function middleware(): RequestIdMiddleware {
  return new RequestIdMiddleware(new ServiceState(), new Metrics());
}

describe('the request identifier', () => {
  it('generates an identifier of twenty-six characters from the Crockford alphabet', () => {
    const identifier = generateRequestId();

    expect(identifier).toHaveLength(REQUEST_ID_LENGTH);
    expect(identifier).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    for (const character of identifier) {
      expect(REQUEST_ID_ALPHABET).toContain(character);
    }
  });

  it('generates a different identifier for every request', () => {
    const identifiers = new Set<string>();
    for (let attempt = 0; attempt < 500; attempt += 1) {
      identifiers.add(generateRequestId());
    }

    expect(identifiers.size).toBe(500);
  });

  it('generates identifiers that sort in the order they were issued', async () => {
    const first = generateRequestId();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = generateRequestId();

    expect(first < second).toBe(true);
  });

  it('UT-OPS-02 accepts a safe identifier and holds it in its canonical form', () => {
    expect(isSafeRequestId(SAFE_IDENTIFIER)).toBe(true);
    expect(acceptRequestId(SAFE_IDENTIFIER)).toBe(SAFE_IDENTIFIER);
    expect(acceptRequestId(SAFE_IDENTIFIER.toLowerCase())).toBe(SAFE_IDENTIFIER);
  });

  it('refuses an identifier that is empty, too long, or outside the alphabet', () => {
    expect(acceptRequestId(undefined)).toBeUndefined();
    expect(acceptRequestId('')).toBeUndefined();
    expect(acceptRequestId('A'.repeat(65))).toBeUndefined();
    expect(acceptRequestId('has-a-dash')).toBeUndefined();
    expect(acceptRequestId('has a space')).toBeUndefined();
    expect(acceptRequestId('ILOU')).toBeUndefined();
    expect(acceptRequestId('line\nbreak')).toBeUndefined();
  });

  it('UT-OPS-10 puts the same identifier in the header, the log line and the error body', () => {
    const response = new FakeResponse();
    const capture = captureLogLines();

    try {
      middleware().use(
        fakeRequest({ headers: { 'x-request-id': SAFE_IDENTIFIER } }),
        response as unknown as Response,
        () => {
          new ErrorContractFilter().catch(new NotFoundException(), hostFor(response));
          response.finish();
        },
      );
    } finally {
      capture.restore();
    }

    const lines = parseLogLines(capture.lines);
    const body = response.body as ErrorResponseBody;

    expect(response.headers[REQUEST_ID_HEADER]).toBe(SAFE_IDENTIFIER);
    expect(body.error.requestId).toBe(SAFE_IDENTIFIER);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.['requestId']).toBe(SAFE_IDENTIFIER);
    expect(lines[0]?.['event']).toBe('http.request');
    expect(lines[0]?.['level']).toBe('info');
    expect(lines[0]?.['method']).toBe('GET');
    expect(lines[0]?.['status']).toBe(404);
    expect(typeof lines[0]?.['durationMs']).toBe('number');
  });

  it('writes a line for a failure that happened before the request reached the middleware', () => {
    const response = new FakeResponse();
    const capture = captureLogLines();

    try {
      new ErrorContractFilter().catch(new URIError('URI malformed'), hostFor(response));
    } finally {
      capture.restore();
    }

    const lines = parseLogLines(capture.lines);
    const body = response.body as ErrorResponseBody;

    expect(lines).toHaveLength(1);
    expect(lines[0]?.['requestId']).toBe(response.headers[REQUEST_ID_HEADER]);
    expect(lines[0]?.['requestId']).toBe(body.error.requestId);
    expect(lines[0]?.['errorCode']).toBe('VALIDATION_ERROR');
    expect(lines[0]?.['status']).toBe(400);
  });

  it('strips the control characters from a path and bounds its length', () => {
    const response = new FakeResponse();
    const capture = captureLogLines();
    const hostilePath = `/no-such-route\u0000${'x'.repeat(900)}`;

    try {
      middleware().use(fakeRequest({ path: hostilePath }), response as unknown as Response, () => {
        new ErrorContractFilter().catch(new NotFoundException(), hostFor(response));
        response.finish();
      });
    } finally {
      capture.restore();
    }

    const lines = parseLogLines(capture.lines);
    const route = String(lines[0]?.['route']);

    expect(lines).toHaveLength(1);
    expect(route).not.toMatch(/[\u0000-\u001f\u007f]/);
    expect(route.length).toBeLessThanOrEqual(512);
    expect(route.startsWith('/no-such-route')).toBe(true);
  });

  it('gives two requests two different identifiers', () => {
    const first = new FakeResponse();
    const second = new FakeResponse();

    for (const response of [first, second]) {
      middleware().use(fakeRequest(), response as unknown as Response, () => {
        new ErrorContractFilter().catch(new NotFoundException(), hostFor(response));
        response.finish();
      });
    }

    expect(first.headers[REQUEST_ID_HEADER]).not.toBe(second.headers[REQUEST_ID_HEADER]);
  });

  it('writes a discarded identifier nowhere', () => {
    const response = new FakeResponse();
    const capture = captureLogLines();

    try {
      middleware().use(
        fakeRequest({ headers: { 'x-request-id': 'not-safe!' } }),
        response as unknown as Response,
        () => {
          new ErrorContractFilter().catch(new NotFoundException(), hostFor(response));
          response.finish();
        },
      );
    } finally {
      capture.restore();
    }

    const written = [
      JSON.stringify(response.headers),
      JSON.stringify(response.body),
      capture.lines.join(''),
    ].join('');

    expect(written).not.toContain('not-safe!');
    expect(response.headers[REQUEST_ID_HEADER]).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  });
});
