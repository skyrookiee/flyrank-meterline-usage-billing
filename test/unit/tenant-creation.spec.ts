import { ERROR_CATALOGUE } from '../../src/errors/catalogue';
import { ServiceError } from '../../src/errors/service-error';
import type { QueryResult } from '../../src/database/database-client';
import {
  checkTenantName,
  deriveTenantIdentifier,
  TENANT_IDENTIFIER_MAX_LENGTH,
  TENANT_NAME_MAX_LENGTH,
  TENANT_NAME_MIN_LENGTH,
} from '../../src/identity/tenant-identifier';
import { TenantCreator } from '../../src/identity/tenant-creation';

   
                                                      
  
                                                                                             
                                                                                               
                                                                               
   

                                                                       
const STORE_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/;

   
                                                       
  
                                                                                             
                                         
   
class FakeStore {
  readonly held = new Set<string>();
  readonly statements: string[] = [];

  query(text: string, values: readonly unknown[] = []): Promise<QueryResult> {
    this.statements.push(text);

    if (text.startsWith('SELECT')) {
      const slug = String(values[0]);
      return Promise.resolve(
        this.held.has(slug) ? { rows: [{ slug }], rowCount: 1 } : { rows: [], rowCount: 0 },
      );
    }

    const name = String(values[0]);
    const slug = String(values[1]);
    if (this.held.has(slug)) {
                                                                                               
                                  
      return Promise.resolve({ rows: [], rowCount: 0 });
    }

    this.held.add(slug);
    return Promise.resolve({
      rows: [{ id: `id-of-${slug}`, name, slug, status: 'active' }],
      rowCount: 1,
    });
  }
}

describe('the tenant identifier derivation', () => {
  it('UT-IDN-05 turns a plain display name into the expected identifier', () => {
    expect(deriveTenantIdentifier('Ada Analytics')).toBe('ada-analytics');
  });

  it('UT-IDN-05 normalises punctuation, spacing and capitalisation', () => {
    expect(deriveTenantIdentifier('  Ada   Analytics, Ltd.  ')).toBe('ada-analytics-ltd');
  });

  it('UT-IDN-05 collapses a run of separators into one hyphen', () => {
    expect(deriveTenantIdentifier('Ada___Analytics')).toBe('ada-analytics');
  });

  it('UT-IDN-05 drops a leading and a trailing separator', () => {
    expect(deriveTenantIdentifier('--Ada--')).toBe('ada');
  });

  it('UT-IDN-05 keeps a name of exactly the maximum base length whole', () => {
    const candidate = deriveTenantIdentifier('a'.repeat(TENANT_IDENTIFIER_MAX_LENGTH));

    expect(candidate).toHaveLength(TENANT_IDENTIFIER_MAX_LENGTH);
    expect(candidate).toBe('a'.repeat(TENANT_IDENTIFIER_MAX_LENGTH));
  });

  it('UT-IDN-05 truncates a name one character longer than the base', () => {
    const candidate = deriveTenantIdentifier('a'.repeat(TENANT_IDENTIFIER_MAX_LENGTH + 1));

    expect(candidate).toHaveLength(TENANT_IDENTIFIER_MAX_LENGTH);
    expect(candidate).toBe('a'.repeat(TENANT_IDENTIFIER_MAX_LENGTH));
  });

  it('loses a letter it cannot represent rather than approximating it', () => {
    expect(deriveTenantIdentifier('Café Ünicode')).toBe('caf-nicode');
    expect(deriveTenantIdentifier('日本語')).toBeUndefined();
  });

  it('UT-IDN-05 produces an identifier the store would accept for every case', () => {
    const names = [
      'Ada Analytics',
      '  Ada   Analytics, Ltd.  ',
      'Ada___Analytics',
      '--Ada--',
      'a'.repeat(TENANT_IDENTIFIER_MAX_LENGTH),
      'a'.repeat(TENANT_IDENTIFIER_MAX_LENGTH + 1),
      'Café Ünicode',
    ];

    for (const name of names) {
      const candidate = deriveTenantIdentifier(name) as string;

      expect(candidate).toMatch(STORE_FORMAT);
    }
  });
});

describe('the display name rule', () => {
  it('UT-IDN-06 accepts a name of the minimum length and of the maximum length', () => {
    expect(checkTenantName('a'.repeat(TENANT_NAME_MIN_LENGTH))).toBeUndefined();
    expect(checkTenantName('a'.repeat(TENANT_NAME_MAX_LENGTH))).toBeUndefined();
  });

  it('UT-IDN-06 refuses a name below the minimum length, counting the trimmed name', () => {
    const problem = checkTenantName('a'.repeat(TENANT_NAME_MIN_LENGTH - 1));

    expect(problem?.field).toBe('tenantName');
    expect(problem?.reason).toContain(String(TENANT_NAME_MIN_LENGTH));
  });

  it('UT-IDN-06 refuses a name above the maximum length', () => {
    const problem = checkTenantName('a'.repeat(TENANT_NAME_MAX_LENGTH + 1));

    expect(problem?.field).toBe('tenantName');
    expect(problem?.reason).toContain(String(TENANT_NAME_MAX_LENGTH));
  });

  it('UT-IDN-06 refuses a name of only separators before anything is stored', async () => {
    const store = new FakeStore();
    const creator = new TenantCreator(store);

    const raised = await creator.create('!!! ???').then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(raised).toBeInstanceOf(ServiceError);
    expect((raised as ServiceError).code).toBe('VALIDATION_ERROR');
    expect((raised as ServiceError).details?.fields?.[0]?.field).toBe('tenantName');
    expect((raised as ServiceError).details?.fields?.[0]?.reason).toMatch(/letter or digit/i);
    expect(store.statements).toEqual([]);
  });

  it('UT-IDN-06 distinguishes a name that is too short from a name with no usable character', async () => {
    const store = new FakeStore();
    const creator = new TenantCreator(store);

    const raised = await creator.create('a').then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(raised).toBeInstanceOf(ServiceError);
    expect((raised as ServiceError).details?.fields?.[0]?.reason).toContain(
      String(TENANT_NAME_MIN_LENGTH),
    );
    expect(store.statements).toEqual([]);
  });

  it('reaches the standard error shape as a field-level failure naming the field', async () => {
    const creator = new TenantCreator(new FakeStore());

    const raised = await creator.create('a'.repeat(TENANT_NAME_MAX_LENGTH + 1)).then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(raised).toBeInstanceOf(ServiceError);
    expect((raised as ServiceError).code).toBe('VALIDATION_ERROR');
    expect(ERROR_CATALOGUE[(raised as ServiceError).code]).toBe(400);
    expect((raised as ServiceError).details?.fields).toHaveLength(1);
  });
});

describe('the tenant creation', () => {
  it('creates one tenant with the derived identifier and the trimmed name', async () => {
    const store = new FakeStore();
    const creator = new TenantCreator(store);

    const tenant = await creator.create('  Ada   Analytics, Ltd.  ');

    expect(tenant.slug).toBe('ada-analytics-ltd');
    expect(tenant.name).toBe('Ada   Analytics, Ltd.');
    expect(tenant.status).toBe('active');
    expect(tenant.id).toBe('id-of-ada-analytics-ltd');
    expect(store.held.has('ada-analytics-ltd')).toBe(true);
  });

  it('UT-IDN-06 extends a taken identifier by a numeric suffix', async () => {
    const store = new FakeStore();
    const creator = new TenantCreator(store);

    const first = await creator.create('Ada Analytics');
    const second = await creator.create('Ada Analytics');
    const third = await creator.create('Ada Analytics');

    expect(first.slug).toBe('ada-analytics');
    expect(second.slug).toBe('ada-analytics-2');
    expect(third.slug).toBe('ada-analytics-3');
    expect(store.held.size).toBe(3);
  });

  it('UT-IDN-06 retries when the identifier is taken between the check and the insert', async () => {
    const store = new FakeStore();
    const creator = new TenantCreator(store);

                                                                                               
    const original = store.query.bind(store);
    let checked = false;
    store.query = (text: string, values: readonly unknown[] = []): Promise<QueryResult> => {
      if (text.startsWith('SELECT') && !checked) {
        checked = true;
        store.held.add('ada-analytics');
        return Promise.resolve({ rows: [], rowCount: 0 });
      }
      return original(text, values);
    };

    const tenant = await creator.create('Ada Analytics');

    expect(tenant.slug).toBe('ada-analytics-2');
    expect(store.held.size).toBe(2);
  });

  it('UT-IDN-06 resolves a name whose first ten identifiers are taken', async () => {
    const store = new FakeStore();
    const creator = new TenantCreator(store);

    store.held.add('ada-analytics');
    for (let attempt = 2; attempt <= 10; attempt += 1) {
      store.held.add(`ada-analytics-${attempt}`);
    }

    const tenant = await creator.create('Ada Analytics');

    expect(tenant.slug).toBe('ada-analytics-11');
    expect(store.held.size).toBe(11);
  });

  it('fails in the standard error shape when the retry budget is exhausted', async () => {
    const store = new FakeStore();
    const creator = new TenantCreator(store);

                                                            
    store.query = (text: string, values: readonly unknown[] = []): Promise<QueryResult> => {
      if (text.startsWith('SELECT')) {
        return Promise.resolve({ rows: [{ slug: String(values[0]) }], rowCount: 1 });
      }
      return Promise.resolve({ rows: [], rowCount: 0 });
    };

    const raised = await creator.create('Ada Analytics').then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(raised).toBeInstanceOf(ServiceError);
    expect((raised as ServiceError).code).toBe('INTERNAL_ERROR');
    expect((raised as ServiceError).message).not.toContain('Ada Analytics');
  });

  it('asks the store whether an identifier is taken', async () => {
    const store = new FakeStore();
    const creator = new TenantCreator(store);

    expect(await creator.isTaken('ada-analytics')).toBe(false);

    await creator.create('Ada Analytics');

    expect(await creator.isTaken('ada-analytics')).toBe(true);
  });
});
