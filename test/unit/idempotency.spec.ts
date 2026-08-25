import {
  canonicalRequest,
  classifyDelivery,
  fingerprintOf,
  inspectIdempotencyKey,
  IDEMPOTENCY_KEY_MAX_LENGTH,
} from '../../src/metering/idempotency';
import { isBillableRequest } from '../../src/metering/billable-routes';

   
                                                                        
  
                                                                                            
                                                                                             
                                                                                
   

const BODY = {
  prompt: 'count the meters',
  options: { unit: 'm3', precision: 3 },
  tags: ['north', 'south'],
};

describe('the idempotency key', () => {
  it('UT-MTR-02 is absent when the header was not sent at all', () => {
    expect(inspectIdempotencyKey(undefined)).toEqual({ kind: 'absent' });
  });

  it('UT-MTR-02 is refused when it is empty', () => {
    expect(inspectIdempotencyKey('').kind).toBe('invalid');
  });

  it('UT-MTR-02 is refused when it holds nothing but whitespace', () => {
    expect(inspectIdempotencyKey('   ').kind).toBe('invalid');
    expect(inspectIdempotencyKey('\t').kind).toBe('invalid');
    expect(inspectIdempotencyKey('\n').kind).toBe('invalid');
  });

  it('UT-MTR-02 is refused when it is longer than the bound', () => {
    expect(inspectIdempotencyKey('a'.repeat(IDEMPOTENCY_KEY_MAX_LENGTH)).kind).toBe('valid');
    expect(inspectIdempotencyKey('a'.repeat(IDEMPOTENCY_KEY_MAX_LENGTH + 1)).kind).toBe('invalid');
  });

  it('UT-MTR-02 is refused when it carries a control character', () => {
    expect(inspectIdempotencyKey('key\none').kind).toBe('invalid');
    expect(inspectIdempotencyKey('key\u0000one').kind).toBe('invalid');
    expect(inspectIdempotencyKey('key\u007fone').kind).toBe('invalid');
  });

  it('UT-MTR-02 is kept verbatim when it is within the bounds', () => {
    const key = 'K-42_caller.chosen';

    expect(inspectIdempotencyKey(key)).toEqual({ kind: 'valid', key });
  });
});

describe('the request fingerprint', () => {
  it('UT-MTR-01 is a lowercase hexadecimal digest of a fixed length', () => {
    expect(fingerprintOf('POST', '/v1/meter', BODY)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('UT-MTR-01 is the same for the same request', () => {
    expect(fingerprintOf('POST', '/v1/meter', BODY)).toBe(fingerprintOf('POST', '/v1/meter', BODY));
  });

  it('UT-MTR-01 changes when the method changes', () => {
    expect(fingerprintOf('PUT', '/v1/meter', BODY)).not.toBe(
      fingerprintOf('POST', '/v1/meter', BODY),
    );
  });

  it('UT-MTR-01 changes when the path changes', () => {
    expect(fingerprintOf('POST', '/v1/generate', BODY)).not.toBe(
      fingerprintOf('POST', '/v1/meter', BODY),
    );
  });

  it('UT-MTR-01 changes when a value in the body changes', () => {
    const changed = { ...BODY, prompt: 'count the meters again' };

    expect(fingerprintOf('POST', '/v1/meter', changed)).not.toBe(
      fingerprintOf('POST', '/v1/meter', BODY),
    );
  });

  it('UT-MTR-01 does not change when the body keys are written in another order', () => {
    const reordered = {
      tags: ['north', 'south'],
      options: { precision: 3, unit: 'm3' },
      prompt: 'count the meters',
    };

    expect(fingerprintOf('POST', '/v1/meter', reordered)).toBe(
      fingerprintOf('POST', '/v1/meter', BODY),
    );
  });

  it('UT-MTR-01 does not change when the body keys of a nested object are written in another order', () => {
    const first = { options: { unit: 'm3', precision: 3 } };
    const second = { options: { precision: 3, unit: 'm3' } };

    expect(fingerprintOf('POST', '/v1/meter', first)).toBe(
      fingerprintOf('POST', '/v1/meter', second),
    );
  });

  it('UT-MTR-01 does not change when the body was written with insignificant whitespace', () => {
    const compact = JSON.parse('{"a":1,"b":{"c":2}}') as unknown;
    const spaced = JSON.parse('{\n  "a": 1,\n  "b": { "c": 2 }\n}') as unknown;

    expect(fingerprintOf('POST', '/v1/meter', spaced)).toBe(
      fingerprintOf('POST', '/v1/meter', compact),
    );
  });

  it('UT-MTR-01 keeps the order of an array', () => {
    expect(fingerprintOf('POST', '/v1/meter', { tags: ['north', 'south'] })).not.toBe(
      fingerprintOf('POST', '/v1/meter', { tags: ['south', 'north'] }),
    );
  });

  it('UT-MTR-01 treats a request with no body as one with an empty body', () => {
    expect(fingerprintOf('POST', '/v1/meter', undefined)).toBe(
      fingerprintOf('POST', '/v1/meter', {}),
    );
  });

  it('does not let the query string into the digest', () => {
    expect(fingerprintOf('POST', '/v1/meter?unit=m3', BODY)).toBe(
      fingerprintOf('POST', '/v1/meter', BODY),
    );
  });

  it('holds the method, the path and the body, and nothing else', () => {
    expect(canonicalRequest('POST', '/v1/meter', { a: 1 })).toBe(
      '{"method":"POST","path":"/v1/meter","body":{"a":1}}',
    );
  });
});

describe('the delivery decision', () => {
  it('is a replay when the two fingerprints are the same', () => {
    expect(classifyDelivery('a-digest', 'a-digest')).toBe('replay');
  });

  it('is a conflict when the two fingerprints differ', () => {
    expect(classifyDelivery('a-digest', 'another-digest')).toBe('conflict');
  });
});

describe('which routes demand a key', () => {
  it('demands one of a route that is declared billable', () => {
    const routes = [{ method: 'POST', path: '/v1/meter' }];

    expect(isBillableRequest(routes, 'POST', '/v1/meter')).toBe(true);
  });

  it('demands none of any other route', () => {
    const routes = [{ method: 'POST', path: '/v1/meter' }];

    expect(isBillableRequest(routes, 'POST', '/v1/auth/login')).toBe(false);
    expect(isBillableRequest(routes, 'GET', '/v1/meter')).toBe(false);
    expect(isBillableRequest([], 'POST', '/v1/meter')).toBe(false);
  });
});
