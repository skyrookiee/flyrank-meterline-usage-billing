import { validateCurrentPrincipalPayload } from '../../src/identity/current-principal-payload';

   
                                                            
  
                                                                                              
                                                                                             
   

describe('the current-principal payload', () => {
  it('accepts a payload that carries no property', () => {
    expect(validateCurrentPrincipalPayload({})).toEqual({ ok: true });
  });

  it('refuses a property the payload does not declare', () => {
    const validation = validateCurrentPrincipalPayload({
      tenantId: '22222222-2222-4222-8222-222222222222',
    });

    expect(validation).toEqual({
      ok: false,
      problems: [
        {
          field: 'tenantId',
          reason: 'The payload does not declare this field.',
        },
      ],
    });
  });

  it('names every offending property in one answer', () => {
    const validation = validateCurrentPrincipalPayload({ tenantId: 'a', nickname: 'b' });

    expect(validation.ok).toBe(false);
    if (!validation.ok) {
      expect(validation.problems.map((problem) => problem.field)).toEqual(['tenantId', 'nickname']);
    }
  });

  it('reads a payload that is not an object as carrying no property', () => {
    expect(validateCurrentPrincipalPayload(undefined)).toEqual({ ok: true });
    expect(validateCurrentPrincipalPayload('a string')).toEqual({ ok: true });
    expect(validateCurrentPrincipalPayload(null)).toEqual({ ok: true });
  });
});
