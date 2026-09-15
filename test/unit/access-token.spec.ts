import { createHmac } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { ServiceError } from '../../src/errors/service-error';
import { AccessTokenService } from '../../src/identity/access-token';

   
                                         
  
                                                                                           
                                                                                           
                                                                                              
                                      
   

const SECRET = 'meterline-unit-signing-secret-value-000001';
const OTHER_SECRET = 'meterline-unit-signing-secret-value-000002';
const LIFETIME = 86_400;
const ISSUED_AT = new Date('2026-10-26T12:00:00.000Z');
const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

class TestClock {
  constructor(private instant: Date) {}

  now(): Date {
    return this.instant;
  }

  at(instant: Date): void {
    this.instant = instant;
  }
}

function service(clock: TestClock = new TestClock(ISSUED_AT)): AccessTokenService {
  return new AccessTokenService(SECRET, LIFETIME, clock);
}

function otherService(clock: TestClock = new TestClock(ISSUED_AT)): AccessTokenService {
  return new AccessTokenService(OTHER_SECRET, LIFETIME, clock);
}

                                                                  
function payloadOf(token: string): Record<string, unknown> {
  const body = token.split('.')[1] as string;
  return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
}

function tokenWith(payload: Record<string, unknown>, secret: string): string {
  const head = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), 'utf8').toString(
    'base64url',
  );
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${signature}`;
}

function refusalOf(work: () => unknown): ServiceError {
  try {
    work();
  } catch (error) {
    return error as ServiceError;
  }
  throw new Error('the work did not fail');
}

function sourceFiles(root: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(root)) {
    const path = join(root, entry);
    if (statSync(path).isDirectory()) {
      found.push(...sourceFiles(path));
    } else if (path.endsWith('.ts')) {
      found.push(path);
    }
  }
  return found;
}

describe('the issued token', () => {
  it('UT-IDN-09 carries exactly the five claims and nothing else', () => {
    const issued = service().issue('user-1', 'tenant-1', 'owner');
    const claims = payloadOf(issued.token);

    expect(Object.keys(claims).sort()).toEqual(['exp', 'iat', 'role', 'sub', 'tid']);
    expect(claims['sub']).toBe('user-1');
    expect(claims['tid']).toBe('tenant-1');
    expect(claims['role']).toBe('owner');
  });

  it('UT-IDN-09 expires exactly the configured duration after it was issued', () => {
    const issued = service().issue('user-1', 'tenant-1', 'owner');
    const claims = payloadOf(issued.token);

    expect(claims['iat']).toBe(ISSUED_AT.getTime() / 1000);
    expect(claims['exp']).toBe((claims['iat'] as number) + LIFETIME);
    expect(issued.expiresIn).toBe(LIFETIME);
  });
});

describe('the verified token', () => {
  it('UT-IDN-09 verifies with the configured secret and gives back the claims', () => {
    const issued = service().issue('user-1', 'tenant-1', 'owner');

    expect(service().verify(issued.token)).toEqual({
      sub: 'user-1',
      tid: 'tenant-1',
      role: 'owner',
      iat: ISSUED_AT.getTime() / 1000,
      exp: ISSUED_AT.getTime() / 1000 + LIFETIME,
    });
  });

  it('UT-IDN-09 refuses a token signed with a different secret', () => {
    const issued = otherService().issue('user-1', 'tenant-1', 'owner');

    expect(refusalOf(() => service().verify(issued.token)).code).toBe('UNAUTHORIZED');
  });

  it('UT-IDN-09 refuses a payload that was altered after it was signed', () => {
    const issued = service().issue('user-1', 'tenant-1', 'owner');
    const [head, body, signature] = issued.token.split('.') as [string, string, string];
    const altered = Buffer.from(
      JSON.stringify({ ...payloadOf(issued.token), sub: 'user-2' }),
      'utf8',
    ).toString('base64url');

    expect(refusalOf(() => service().verify(`${head}.${altered}.${signature}`)).code).toBe(
      'UNAUTHORIZED',
    );
    expect(body).not.toBe(altered);
  });

  it('refuses a token issued for one user that carries another subject', () => {
    const forged = tokenWith(
      {
        sub: 'user-2',
        tid: 'tenant-1',
        role: 'owner',
        iat: ISSUED_AT.getTime() / 1000,
        exp: ISSUED_AT.getTime() / 1000 + LIFETIME,
      },
      OTHER_SECRET,
    );

    expect(refusalOf(() => service().verify(forged)).code).toBe('UNAUTHORIZED');
  });

  it('gives every refusal the same failure', () => {
    const clock = new TestClock(ISSUED_AT);
    const valid = service(clock).issue('user-1', 'tenant-1', 'owner');
    const claims = payloadOf(valid.token);
    const issuedAt = claims['iat'] as number;

    const expired = new TestClock(new Date((issuedAt + LIFETIME + 1) * 1000));

    const refusals = [
      refusalOf(() => service(clock).verify('not-a-token')),
      refusalOf(() => service(clock).verify('')),
      refusalOf(() => service(clock).verify('a.b.c')),
      refusalOf(() =>
        service(clock).verify(otherService(clock).issue('user-1', 'tenant-1', 'owner').token),
      ),
      refusalOf(() => service(expired).verify(valid.token)),
      refusalOf(() => service(clock).verify(tokenWith({ ...claims, nbf: issuedAt + 60 }, SECRET))),
      refusalOf(() => service(clock).verify(tokenWith({ ...claims, sub: undefined }, SECRET))),
      refusalOf(() => service(clock).verify(tokenWith({ ...claims, tid: 42 }, SECRET))),
      refusalOf(() => service(clock).verify(tokenWith({ ...claims, role: 'admin' }, SECRET))),
      refusalOf(() => service(clock).verify(tokenWith({ ...claims, iat: 'now' }, SECRET))),
    ];

    for (const refusal of refusals) {
      expect(refusal).toBeInstanceOf(ServiceError);
      expect(refusal.code).toBe('UNAUTHORIZED');
      expect(refusal.message).toBe(refusals[0]?.message);
      expect(refusal.details).toBeUndefined();
    }
  });

  it('is still valid at its expiry instant and refused one second later', () => {
    const clock = new TestClock(ISSUED_AT);
    const issued = service(clock).issue('user-1', 'tenant-1', 'owner');
    const issuedAt = ISSUED_AT.getTime() / 1000;

    const lastValid = new TestClock(new Date((issuedAt + LIFETIME) * 1000));
    const expired = new TestClock(new Date((issuedAt + LIFETIME + 1) * 1000));

    expect(service(lastValid).verify(issued.token).sub).toBe('user-1');
    expect(refusalOf(() => service(expired).verify(issued.token)).code).toBe('UNAUTHORIZED');
  });

  it('refuses a token whose not-before instant has not arrived', () => {
    const clock = new TestClock(ISSUED_AT);
    const claims = payloadOf(service(clock).issue('user-1', 'tenant-1', 'owner').token);
    const early = tokenWith({ ...claims, nbf: ISSUED_AT.getTime() / 1000 + 60 }, SECRET);

    expect(refusalOf(() => service(clock).verify(early)).code).toBe('UNAUTHORIZED');
  });
});

describe('where a token may be issued', () => {
  it('is issued from the registration and the login only', () => {
                                                                                      
                                                                
    const issuers = sourceFiles(SOURCE_ROOT).filter((file) =>
      /\.tokens\.issue\(/.test(readFileSync(file, 'utf8')),
    );

    expect(issuers.map((file) => relative(SOURCE_ROOT, file).split(sep).join('/')).sort()).toEqual([
      'identity/login.ts',
      'identity/registration.ts',
    ]);
  });
});
