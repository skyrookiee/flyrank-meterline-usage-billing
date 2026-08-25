import {
  REGISTRATION_FIELDS,
  validateRegistrationPayload,
} from '../../src/identity/registration-payload';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../../src/identity/password-policy';
import {
  TENANT_NAME_MAX_LENGTH,
  TENANT_NAME_MIN_LENGTH,
} from '../../src/identity/tenant-identifier';

   
                                               
  
                                                                                              
                                                                        
   

const CONFORMING = {
  email: 'ada@example.com',
  password: 'correct horse battery staple',
  tenantName: 'Ada Analytics',
};

function fieldsOf(payload: unknown): string[] {
  const result = validateRegistrationPayload(payload);
  return result.ok ? [] : result.problems.map((problem) => problem.field);
}

describe('the registration payload', () => {
  it('declares exactly the three fields the contract names', () => {
    expect([...REGISTRATION_FIELDS]).toEqual(['email', 'password', 'tenantName']);
  });

  it('UT-IDN-07 accepts a conforming payload', () => {
    const result = validateRegistrationPayload(CONFORMING);

    expect(result.ok).toBe(true);
  });

  it('UT-IDN-07 refuses a missing address and names the field', () => {
    const result = validateRegistrationPayload({ ...CONFORMING, email: undefined });

    expect(result.ok).toBe(false);
    expect(fieldsOf({ ...CONFORMING, email: undefined })).toContain('email');
  });

  it('UT-IDN-07 refuses a malformed address and names the field', () => {
    expect(fieldsOf({ ...CONFORMING, email: 'not-an-address' })).toContain('email');
    expect(fieldsOf({ ...CONFORMING, email: 'ada@' })).toContain('email');
    expect(fieldsOf({ ...CONFORMING, email: '@example.com' })).toContain('email');
    expect(fieldsOf({ ...CONFORMING, email: 'ada example@test.com' })).toContain('email');
  });

  it('UT-IDN-07 refuses an address without a domain and names the field', () => {
    expect(fieldsOf({ ...CONFORMING, email: 'ada@example' })).toContain('email');
  });

  it('UT-IDN-07 refuses a missing password and names the field', () => {
    expect(fieldsOf({ ...CONFORMING, password: undefined })).toContain('password');
  });

  it('UT-IDN-07 refuses a password below the creation minimum and names the field', () => {
    const result = validateRegistrationPayload({
      ...CONFORMING,
      password: 'a'.repeat(PASSWORD_MIN_LENGTH - 1),
    });

    expect(result.ok).toBe(false);
    expect(fieldsOf({ ...CONFORMING, password: 'a'.repeat(PASSWORD_MIN_LENGTH - 1) })).toContain(
      'password',
    );
  });

  it('UT-IDN-07 refuses a password above the creation maximum and names the field', () => {
    expect(fieldsOf({ ...CONFORMING, password: 'a'.repeat(PASSWORD_MAX_LENGTH + 1) })).toContain(
      'password',
    );
  });

  it('UT-IDN-07 refuses a common password and names the field', () => {
    expect(fieldsOf({ ...CONFORMING, password: 'password1234' })).toContain('password');
  });

  it('UT-IDN-07 refuses a missing display name and names the field', () => {
    expect(fieldsOf({ ...CONFORMING, tenantName: undefined })).toContain('tenantName');
  });

  it('UT-IDN-07 refuses a display name below the minimum and names the field', () => {
    expect(fieldsOf({ ...CONFORMING, tenantName: 'a' })).toContain('tenantName');
  });

  it('UT-IDN-07 refuses a display name above the maximum and names the field', () => {
    expect(
      fieldsOf({ ...CONFORMING, tenantName: 'a'.repeat(TENANT_NAME_MAX_LENGTH + 1) }),
    ).toContain('tenantName');
  });

  it('UT-IDN-07 refuses an undeclared property and names it', () => {
    const result = validateRegistrationPayload({ ...CONFORMING, slug: 'chosen-by-the-caller' });

    expect(result.ok).toBe(false);
    expect(fieldsOf({ ...CONFORMING, slug: 'chosen-by-the-caller' })).toContain('slug');
  });

  it('UT-IDN-07 names every offending field in one answer', () => {
    const fields = fieldsOf({
      email: 'not-an-address',
      password: 'short',
      tenantName: 'a',
      slug: 'chosen-by-the-caller',
    });

    expect(fields).toEqual(['email', 'password', 'tenantName', 'slug']);
  });

  it('UT-IDN-04 accepts the two boundary lengths', () => {
    expect(
      validateRegistrationPayload({
        ...CONFORMING,
        password: 'a'.repeat(PASSWORD_MIN_LENGTH),
        tenantName: 'a'.repeat(TENANT_NAME_MIN_LENGTH),
      }).ok,
    ).toBe(true);
    expect(
      validateRegistrationPayload({
        ...CONFORMING,
        password: 'a'.repeat(PASSWORD_MAX_LENGTH),
        tenantName: 'a'.repeat(TENANT_NAME_MAX_LENGTH),
      }).ok,
    ).toBe(true);
  });

  it('lower-cases the address, trims the display name, and leaves the password as it was', () => {
    const result = validateRegistrationPayload({
      email: 'Ada@Example.COM',
      password: '  spaces around it are part of it  ',
      tenantName: '  Ada Analytics  ',
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.email).toBe('ada@example.com');
    expect(result.value.tenantName).toBe('Ada Analytics');
    expect(result.value.password).toBe('  spaces around it are part of it  ');
  });

  it('refuses an address carrying spaces, because an address is not trimmed', () => {
    expect(fieldsOf({ ...CONFORMING, email: ' ada@example.com ' })).toContain('email');
  });

  it('refuses a payload that is not an object at all', () => {
    expect(validateRegistrationPayload(undefined).ok).toBe(false);
    expect(validateRegistrationPayload(null).ok).toBe(false);
    expect(validateRegistrationPayload('a string').ok).toBe(false);
    expect(validateRegistrationPayload([]).ok).toBe(false);
  });
});
