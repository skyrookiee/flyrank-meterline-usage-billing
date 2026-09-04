import { demoAccount } from '../../src/release/release-gate';

   
                                                 
  
                                                                                            
                                                                                
   

const SECTION = [
  '### 6.2 The demo tenant',
  '',
  'The demo tenant is what a stranger meets when they start the stack, and it is inserted by',
  '`npm run seed`. It is a tenant named `Meterline Demo`, with an owner user',
  '`demo.owner@example.com` whose password is `meterline-demo-owner-2026`, and a subscription on',
  'the free plan for the current period.',
].join('\n');

const ACCOUNT = {
  address: 'demo.owner@example.com',
  tenantName: 'Meterline Demo',
  password: 'meterline-demo-owner-2026',
};

describe('the demonstration account the documents state', () => {
  it('E2E-REL-46 passes when the document and the seed name the same account', () => {
    const account = demoAccount({ document: SECTION, account: ACCOUNT });

    expect(account.mismatches).toEqual([]);
  });

  it('E2E-REL-46 names a tenant the seed does not create', () => {
    const account = demoAccount({
      document: SECTION,
      account: { ...ACCOUNT, tenantName: 'Another Tenant' },
    });

    expect(account.mismatches.join(' ')).toContain('Meterline Demo');
  });

  it('E2E-REL-46 names an owner the seed does not create', () => {
    const account = demoAccount({
      document: SECTION,
      account: { ...ACCOUNT, address: 'someone@example.com' },
    });

    expect(account.mismatches.join(' ')).toContain('demo.owner@example.com');
  });

  it('E2E-REL-46 names a password the seed does not create', () => {
    const account = demoAccount({
      document: SECTION,
      account: { ...ACCOUNT, password: 'another-password-2026' },
    });

    expect(account.mismatches.join(' ')).toContain('meterline-demo-owner-2026');
  });

  it('E2E-REL-46 names a document that states no account at all', () => {
    const account = demoAccount({
      document: '### 6.2 The demo tenant\n\nNothing here.',
      account: ACCOUNT,
    });

    expect(account.mismatches.length).toBeGreaterThan(0);
  });
});
