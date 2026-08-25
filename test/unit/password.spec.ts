import { buildErrorBody, ERROR_CATALOGUE } from '../../src/errors/catalogue';
import { ServiceError } from '../../src/errors/service-error';
import {
  checkPasswordForCreation,
  checkPasswordForLogin,
  COMMON_PASSWORDS,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  passwordRefusal,
} from '../../src/identity/password-policy';
import { PasswordHasher } from '../../src/identity/password-hasher';
import type { HashCost } from '../../src/identity/password-hasher';

const COST: HashCost = { memoryKib: 19456, iterations: 2, parallelism: 1 };

   
                                                 
  
                                                                                            
                                                                                     
   
describe('the password hasher', () => {
  const hasher = new PasswordHasher(COST);
  const password = 'correct horse battery staple';

  it('UT-IDN-01 produces a PHC string that carries the configured cost', async () => {
    const stored = await hasher.hash(password);

    expect(stored).toMatch(/^\$argon2id\$v=19\$m=19456,p=1,t=2\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/);
    expect(stored).not.toContain(password);
  });

  it('UT-IDN-01 produces a different stored credential every time, and both verify', async () => {
    const first = await hasher.hash(password);
    const second = await hasher.hash(password);

    expect(first).not.toBe(second);
    await expect(hasher.verify(first, password)).resolves.toBe(true);
    await expect(hasher.verify(second, password)).resolves.toBe(true);
  });

  it('holds the same cost in both stored credentials, so the difference is the salt', async () => {
    const first = await hasher.hash(password);
    const second = await hasher.hash(password);

    const costOf = (stored: string): string => stored.split('$').slice(0, 4).join('$');
    expect(costOf(first)).toBe(costOf(second));
    expect(costOf(first)).toBe('$argon2id$v=19$m=19456,p=1,t=2');
  });

  it('UT-IDN-02 verifies the right password and refuses a different one', async () => {
    const stored = await hasher.hash(password);

    await expect(hasher.verify(stored, password)).resolves.toBe(true);
    await expect(hasher.verify(stored, 'correct horse battery stapl')).resolves.toBe(false);
    await expect(hasher.verify(stored, 'Correct horse battery staple')).resolves.toBe(false);
  });

  it('UT-IDN-02 refuses an empty password', async () => {
    const stored = await hasher.hash(password);

    await expect(hasher.verify(stored, '')).resolves.toBe(false);
  });

  it('UT-IDN-02 treats a stored credential that is not a well-formed string as a mismatch', async () => {
    await expect(hasher.verify('not-a-phc-string', password)).resolves.toBe(false);
    await expect(hasher.verify('', password)).resolves.toBe(false);
    await expect(hasher.verify('$argon2id$v=19$m=1,p=1,t=1$bad$bad', password)).resolves.toBe(
      false,
    );
  });

  it('UT-IDN-02 leaves the stored credential unchanged when a comparison fails', async () => {
    const stored = await hasher.hash(password);

    await hasher.verify(stored, 'a-different-password');

    expect(stored).toBe(stored);
    await expect(hasher.verify(stored, password)).resolves.toBe(true);
  });

  it('refuses a cost that is not a positive integer', () => {
    expect(() => new PasswordHasher({ memoryKib: 0, iterations: 2, parallelism: 1 })).toThrow();
    expect(() => new PasswordHasher({ memoryKib: 19456, iterations: 0, parallelism: 1 })).toThrow();
    expect(() => new PasswordHasher({ memoryKib: 19456, iterations: 2, parallelism: 0 })).toThrow();
    expect(() => new PasswordHasher({ memoryKib: 1.5, iterations: 2, parallelism: 1 })).toThrow();
  });

  it('reports a credential it cannot produce in the standard error shape', async () => {
                                                                                          
                                                                   
    const hasher = new PasswordHasher({ memoryKib: 1, iterations: 2, parallelism: 1 });

    const raised = await hasher.hash(password).then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(raised).toBeInstanceOf(ServiceError);
    expect((raised as ServiceError).code).toBe('INTERNAL_ERROR');
    expect((raised as ServiceError).message).not.toContain(password);
    expect((raised as ServiceError).message).not.toContain('Memory cost');
    expect((raised as ServiceError).details).toBeUndefined();
  });
});

describe('the creation password policy', () => {
  it('UT-IDN-03 accepts a password that satisfies the policy', () => {
    expect(checkPasswordForCreation('correct horse battery staple')).toBeUndefined();
  });

  it('UT-IDN-03 refuses a password below the minimum length', () => {
    const problem = checkPasswordForCreation('a'.repeat(PASSWORD_MIN_LENGTH - 1));

    expect(problem?.field).toBe('password');
    expect(problem?.reason).toContain(String(PASSWORD_MIN_LENGTH));
  });

  it('UT-IDN-03 refuses a password above the maximum length', () => {
    const problem = checkPasswordForCreation('a'.repeat(PASSWORD_MAX_LENGTH + 1));

    expect(problem?.field).toBe('password');
    expect(problem?.reason).toContain(String(PASSWORD_MAX_LENGTH));
  });

  it('UT-IDN-03 refuses a common password', () => {
    const problem = checkPasswordForCreation(COMMON_PASSWORDS[0] as string);

    expect(problem?.field).toBe('password');
    expect(problem?.reason).toMatch(/common/i);
  });

  it('UT-IDN-03 lists only passwords the length rule would have accepted', () => {
    for (const listed of COMMON_PASSWORDS) {
      expect(listed.length).toBeGreaterThanOrEqual(PASSWORD_MIN_LENGTH);
      expect(listed.length).toBeLessThanOrEqual(PASSWORD_MAX_LENGTH);
    }
  });

  it('UT-IDN-03 refuses a common password whatever the case of one letter', () => {
    const listed = COMMON_PASSWORDS[0] as string;
    const varied = listed[0]!.toUpperCase() + listed.slice(1);

    expect(checkPasswordForCreation(varied)?.field).toBe('password');
  });

  it('accepts a password of exactly the minimum length', () => {
    expect(checkPasswordForCreation('a'.repeat(PASSWORD_MIN_LENGTH))).toBeUndefined();
  });

  it('accepts a password of exactly the maximum length', () => {
    expect(checkPasswordForCreation('a'.repeat(PASSWORD_MAX_LENGTH))).toBeUndefined();
  });

  it('counts the password as it was submitted, without trimming it', () => {
    expect(checkPasswordForCreation('  a-b-c-d-e-f  ')).toBeUndefined();
    expect(checkPasswordForCreation('            ')).toBeUndefined();
    expect(checkPasswordForCreation(' a-b-c-d-e-f ')).toBeUndefined();
  });
});

describe('the login password check', () => {
  it('accepts a password shorter than the creation minimum', () => {
    expect(checkPasswordForLogin('short')).toBeUndefined();
  });

  it('accepts a common password, because the creation policy is not re-applied', () => {
    expect(checkPasswordForLogin(COMMON_PASSWORDS[0] as string)).toBeUndefined();
  });

  it('refuses a password over the ceiling', () => {
    const problem = checkPasswordForLogin('a'.repeat(PASSWORD_MAX_LENGTH + 1));

    expect(problem?.field).toBe('password');
    expect(problem?.reason).toContain(String(PASSWORD_MAX_LENGTH));
  });

  it('refuses an absent password', () => {
    const problem = checkPasswordForLogin(undefined);

    expect(problem?.field).toBe('password');
  });
});

describe('the policy refusal', () => {
  it('reaches the standard error shape as a field-level failure naming password', () => {
    const problem = checkPasswordForCreation('short');
    const failure = passwordRefusal(problem as NonNullable<typeof problem>);

    expect(failure).toBeInstanceOf(ServiceError);
    expect(failure.code).toBe('VALIDATION_ERROR');
    expect(ERROR_CATALOGUE[failure.code]).toBe(400);

    const fields = failure.details?.fields ?? [];
    expect(fields).toHaveLength(1);
    expect(fields[0]?.field).toBe('password');
    expect(fields[0]?.reason).not.toBe('');

    const body = buildErrorBody(failure.code, failure.message, 'request-id', failure.details);

    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.requestId).toBe('request-id');
    expect(body.error.details?.fields?.[0]?.field).toBe('password');
  });

  it('carries the reason and not the password', () => {
    const problem = checkPasswordForCreation('a'.repeat(PASSWORD_MIN_LENGTH - 1));
    const failure = passwordRefusal(problem as NonNullable<typeof problem>);

    expect(failure.message).not.toContain('a'.repeat(PASSWORD_MIN_LENGTH - 1));
    expect(failure.details?.fields?.[0]?.reason).toContain(String(PASSWORD_MIN_LENGTH));
  });
});
