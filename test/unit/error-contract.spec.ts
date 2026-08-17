import { NotFoundException } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ERROR_CATALOGUE } from '../../src/errors/catalogue';
import type { ErrorCode, ErrorResponseBody } from '../../src/errors/catalogue';
import { ErrorContractFilter } from '../../src/errors/error-contract.filter';
import { ServiceError } from '../../src/errors/service-error';
import { RequestIdMiddleware } from '../../src/http/request-id.middleware';
import { REQUEST_ID_HEADER } from '../../src/http/request-context';

   
                                                                                            
                                                                     
   
const DOCUMENTED_CATALOGUE: Record<string, number> = {
  VALIDATION_ERROR: 400,
  MISSING_IDEMPOTENCY_KEY: 400,
  INVALID_IDEMPOTENCY_KEY: 400,
  INVALID_PLAN: 400,
  PROMPT_TOO_LONG: 400,
  INVALID_SIGNATURE: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  PLAN_INACTIVE: 402,
  PLAN_LIMIT_EXCEEDED: 402,
  BUDGET_EXCEEDED: 402,
  NOT_FOUND: 404,
  USER_EXISTS: 409,
  IDEMPOTENCY_KEY_CONFLICT: 409,
  QUOTA_EXHAUSTED: 429,
  AI_CONCURRENCY_LIMIT: 429,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  PROVIDER_ERROR: 502,
  PAYMENT_PROVIDER_ERROR: 502,
  PROVIDER_UNAVAILABLE: 503,
  PROVIDER_TIMEOUT: 504,
};

class FakeResponse {
  statusCode = 200;
  headers: Record<string, string> = {};
  body: unknown;

  status(code: number): this {
    this.statusCode = code;
    return this;
  }

  json(payload: unknown): this {
    this.body = payload;
    return this;
  }

  setHeader(name: string, value: string): void {
    this.headers[name] = value;
  }
}

function hostFor(response: FakeResponse): ArgumentsHost {
  return {
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;
}

interface Rendered {
  readonly status: number;
  readonly body: ErrorResponseBody;
  readonly headers: Record<string, string>;
}

function render(exception: unknown): Rendered {
  const response = new FakeResponse();
  new ErrorContractFilter().catch(exception, hostFor(response));
  return {
    status: response.statusCode,
    body: response.body as ErrorResponseBody,
    headers: response.headers,
  };
}

describe('the error contract', () => {
  it('registers exactly the documented catalogue', () => {
    expect({ ...ERROR_CATALOGUE }).toEqual(DOCUMENTED_CATALOGUE);
  });

  it('answers every catalogue code with its documented status', () => {
    for (const [code, status] of Object.entries(DOCUMENTED_CATALOGUE)) {
      const rendered = render(new ServiceError(code as ErrorCode, 'a documented failure'));

      expect(rendered.status).toBe(status);
      expect(rendered.body.error.code).toBe(code);
    }
  });

  it('answers a deliberate refusal with the contract shape', () => {
    const rendered = render(new NotFoundException());

    expect(rendered.status).toBe(404);
    expect(Object.keys(rendered.body)).toEqual(['error']);
    expect(rendered.body.error.code).toBe('NOT_FOUND');
    expect(rendered.body.error.message).not.toBe('');
    expect(rendered.body.error.requestId).toBeTruthy();
    expect('details' in rendered.body.error).toBe(false);
  });

  it('carries nothing but the documented fields in the body', () => {
    const rendered = render(new ServiceError('VALIDATION_ERROR', 'a failure', { fields: [] }));
    const serialised = JSON.stringify(rendered.body);

    expect(Object.keys(rendered.body)).toEqual(['error']);
    expect(Object.keys(rendered.body.error).sort()).toEqual([
      'code',
      'details',
      'message',
      'requestId',
    ]);
    expect(serialised).not.toMatch(/at\s+\w+\s+\(/);
    expect(serialised).not.toMatch(/\.(ts|js)\b/);
    expect(serialised).not.toMatch(/select\s+/i);
  });

  it('answers a malformed request target with a validation failure', () => {
    const rendered = render(new URIError('URI malformed'));

    expect(rendered.status).toBe(400);
    expect(rendered.body.error.code).toBe('VALIDATION_ERROR');
    expect(rendered.body.error.details?.fields?.[0]?.field).toBe('path');
  });

  it('answers an unrecognised fault with a generic message and no internal detail', () => {
    const rendered = render(new Error('the database password is hunter2'));

    expect(rendered.status).toBe(500);
    expect(rendered.body.error.code).toBe('INTERNAL_ERROR');
    expect(rendered.body.error.message).not.toContain('hunter2');
    expect(rendered.body.error.message).not.toMatch(/at\s+\w+\s+\(/);
    expect(JSON.stringify(rendered.body)).not.toContain('hunter2');
  });

  it('answers the same condition with the same code', () => {
    const first = render(new ServiceError('QUOTA_EXHAUSTED', 'one message'));
    const second = render(new ServiceError('QUOTA_EXHAUSTED', 'a different message'));

    expect(first.body.error.code).toBe(second.body.error.code);
    expect(first.status).toBe(second.status);
  });

  it('puts the same identifier on the response and in the body', () => {
    const response = new FakeResponse();
    const filter = new ErrorContractFilter();

    new RequestIdMiddleware().use({} as Request, response as unknown as Response, () => {
      filter.catch(new NotFoundException(), hostFor(response));
    });

    expect(response.headers[REQUEST_ID_HEADER]).toBeTruthy();
    expect((response.body as ErrorResponseBody).error.requestId).toBe(
      response.headers[REQUEST_ID_HEADER],
    );
  });
});
