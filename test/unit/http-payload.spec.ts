import {
  BODY_MUST_BE_AN_OBJECT_REASON,
  UNDECLARED_FIELD_REASON,
  isPlainObject,
  undeclaredFields,
} from '../../src/http/payload';

   
                                                       
  
                                                                                              
                                                                                             
                                        
   
describe('the rules every payload shares', () => {
  it('UT-OPS-15 tells an object from everything else', () => {
    expect(isPlainObject({})).toBe(true);
    expect(isPlainObject({ a: 1 })).toBe(true);
    expect(isPlainObject([])).toBe(false);
    expect(isPlainObject(null)).toBe(false);
    expect(isPlainObject(undefined)).toBe(false);
    expect(isPlainObject('a string')).toBe(false);
    expect(isPlainObject(7)).toBe(false);
  });

  it('UT-OPS-15 names every property the payload does not declare', () => {
    const body = { email: 'a@example.test', nickname: 'a', tenantId: 'b' };

    expect(undeclaredFields(body, ['email', 'password'])).toEqual(['nickname', 'tenantId']);
  });

  it('UT-OPS-15 names nothing when every property is declared', () => {
    expect(undeclaredFields({ email: 'a@example.test' }, ['email', 'password'])).toEqual([]);
  });

  it('UT-OPS-15 names every property when the payload declares none', () => {
    expect(undeclaredFields({ tenantId: 'b' })).toEqual(['tenantId']);
  });

  it('UT-OPS-15 states the two reasons the payloads refuse with', () => {
    expect(UNDECLARED_FIELD_REASON).toBe('The payload does not declare this field.');
    expect(BODY_MUST_BE_AN_OBJECT_REASON).toBe('The request body must be an object.');
  });
});
