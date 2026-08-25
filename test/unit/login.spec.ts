import { ERROR_CATALOGUE } from '../../src/errors/catalogue';
import { ServiceError } from '../../src/errors/service-error';
import type { QueryResult } from '../../src/database/database-client';
import { DatabaseClient } from '../../src/database/database-client';
import { ReadLayer } from '../../src/database/read-layer';
import { LoginService } from '../../src/identity/login';
import { DUMMY_PLAINTEXT } from '../../src/identity/password-hasher';
import { TenantStateReader } from '../../src/identity/tenant-state';
import { PASSWORD_MAX_LENGTH } from '../../src/identity/password-policy';

   
                                                                 
  
                                                                                         
                                                                                             
                                                                                          
   

                                                   
interface StoredUser {
  readonly [key: string]: unknown;
  readonly id: string;
  readonly tenant_id: string;
  readonly email: string;
  readonly password_hash: string;
  readonly role: string;
}

   
                                        
  
                                                                                            
                                                                                             
                             
   
class FakeStore {
  readonly statements: string[] = [];
  readonly bound: unknown[][] = [];
  user: StoredUser | undefined;
  failure: Error | undefined;

  query(text: string, values: readonly unknown[] = []): Promise<QueryResult> {
    this.statements.push(text);
    this.bound.push([...values]);

    if (this.failure !== undefined) {
      return Promise.reject(this.failure);
    }

    if (text.includes('FROM users')) {
      return Promise.resolve(
        this.user === undefined ? { rows: [], rowCount: 0 } : { rows: [this.user], rowCount: 1 },
      );
    }

    return Promise.resolve({ rows: [], rowCount: 0 });
  }
}

   
                                                         
  
                                                                                              
                                                     
   
class CountingHasher {
  readonly compared: { readonly stored: string; readonly password: string }[] = [];
  readonly dummies: string[] = [];

  verify(stored: string, password: string): Promise<boolean> {
    this.compared.push({ stored, password });
    return Promise.resolve(stored === `credential-of-${password}`);
  }

  compareWithDummy(password: string): Promise<void> {
    this.dummies.push(password);
    return Promise.resolve();
  }
}

                                                                                             
class CountingTokens {
  readonly issued: { readonly userId: string; readonly tenantId: string; readonly role: string }[] =
    [];

  issue(userId: string, tenantId: string, role: string): { token: string; expiresIn: number } {
    this.issued.push({ userId, tenantId, role });
    return { token: `token-of-${userId}-${tenantId}-${role}`, expiresIn: 86_400 };
  }
}

   
                                  
  
                                                                                           
                                           
   
function unusedStates(): TenantStateReader {
  const database = new DatabaseClient({
    url: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    maxConnections: 1,
    statementTimeoutMs: 30_000,
  });
  return new TenantStateReader(database, new ReadLayer(database));
}

                                                                       
function service(
  store: FakeStore,
  hasher: CountingHasher,
  tokens: CountingTokens = new CountingTokens(),
): LoginService {
  return new LoginService(store, unusedStates(), hasher, tokens);
}

async function failureOf(work: Promise<unknown>): Promise<ServiceError | undefined> {
  return work.then(
    () => undefined,
    (error: unknown) => error as ServiceError,
  );
}

describe('the login that finds no user', () => {
  it('UT-IDN-08 still performs exactly one comparison, against the dummy credential', async () => {
    const store = new FakeStore();
    const hasher = new CountingHasher();

    const raised = await failureOf(
      service(store, hasher).login({
        email: 'nobody@example.com',
        password: 'correct horse battery staple',
      }),
    );

    expect(raised?.code).toBe('UNAUTHORIZED');
    expect(hasher.dummies).toEqual(['correct horse battery staple']);
    expect(hasher.compared).toEqual([]);
  });

  it('UT-IDN-08 refuses with the standard unauthorised failure', async () => {
    const store = new FakeStore();
    const hasher = new CountingHasher();

    const raised = await failureOf(
      service(store, hasher).login({ email: 'nobody@example.com', password: 'anything at all' }),
    );

    expect(raised).toBeInstanceOf(ServiceError);
    expect(raised?.code).toBe('UNAUTHORIZED');
    expect(ERROR_CATALOGUE[raised?.code ?? 'UNAUTHORIZED']).toBe(401);
    expect(raised?.details).toBeUndefined();
  });

  it('asks the store only for the user, and binds the address', async () => {
    const store = new FakeStore();
    const hasher = new CountingHasher();

    const raised = await failureOf(
      service(store, hasher).login({ email: 'nobody@example.com', password: 'anything at all' }),
    );

    expect(raised?.code).toBe('UNAUTHORIZED');
    expect(store.statements).toHaveLength(1);
    expect(store.statements[0]).toContain('FROM users');
    expect(store.bound[0]).toEqual(['nobody@example.com']);
  });
});

describe('the login that finds a user', () => {
  it('UT-IDN-08 refuses a wrong password with the same failure the unknown address gets', async () => {
    const store = new FakeStore();
    store.user = {
      id: 'user-1',
      tenant_id: 'tenant-1',
      email: 'ada@example.com',
      password_hash: 'credential-of-the-right-password',
      role: 'owner',
    };
    const hasher = new CountingHasher();

    const wrong = await failureOf(
      service(store, hasher).login({ email: 'ada@example.com', password: 'the-wrong-password' }),
    );

    const unknownStore = new FakeStore();
    const unknownHasher = new CountingHasher();
    const unknown = await failureOf(
      service(unknownStore, unknownHasher).login({
        email: 'nobody@example.com',
        password: 'the-wrong-password',
      }),
    );

    expect(wrong?.code).toBe(unknown?.code);
    expect(wrong?.message).toBe(unknown?.message);
    expect(wrong?.details).toEqual(unknown?.details);
    expect(wrong?.message).not.toContain('ada@example.com');
  });

  it('compares the submitted password with the stored credential', async () => {
    const store = new FakeStore();
    store.user = {
      id: 'user-1',
      tenant_id: 'tenant-1',
      email: 'ada@example.com',
      password_hash: 'credential-of-the-right-password',
      role: 'owner',
    };
    const hasher = new CountingHasher();

    const raised = await failureOf(
      service(store, hasher).login({
        email: 'ada@example.com',
        password: 'the-wrong-password',
      }),
    );

    expect(raised?.code).toBe('UNAUTHORIZED');
    expect(hasher.compared).toEqual([
      { stored: 'credential-of-the-right-password', password: 'the-wrong-password' },
    ]);
    expect(hasher.dummies).toEqual([]);
  });
});

describe('the login-time password rule', () => {
  it('UT-IDN-04 lets a password shorter than the creation minimum reach the comparison', async () => {
    const store = new FakeStore();
    const hasher = new CountingHasher();

    const raised = await failureOf(
      service(store, hasher).login({ email: 'ada@example.com', password: 'short' }),
    );

    expect(raised?.code).toBe('UNAUTHORIZED');
    expect(hasher.dummies).toEqual(['short']);
  });

  it('UT-IDN-04 refuses a password over the ceiling before anything is compared', async () => {
    const store = new FakeStore();
    const hasher = new CountingHasher();

    const raised = await failureOf(
      service(store, hasher).login({
        email: 'ada@example.com',
        password: 'a'.repeat(PASSWORD_MAX_LENGTH + 1),
      }),
    );

    expect(raised?.code).toBe('VALIDATION_ERROR');
    expect(raised?.details?.fields?.map((field) => field.field)).toEqual(['password']);
    expect(hasher.compared).toEqual([]);
    expect(hasher.dummies).toEqual([]);
    expect(store.statements).toEqual([]);
  });

  it('UT-IDN-04 refuses an absent password before anything is compared', async () => {
    const store = new FakeStore();
    const hasher = new CountingHasher();

    const raised = await failureOf(service(store, hasher).login({ email: 'ada@example.com' }));

    expect(raised?.code).toBe('VALIDATION_ERROR');
    expect(raised?.details?.fields?.map((field) => field.field)).toEqual(['password']);
    expect(hasher.compared).toEqual([]);
    expect(store.statements).toEqual([]);
  });

  it('refuses a malformed address before anything is compared', async () => {
    const store = new FakeStore();
    const hasher = new CountingHasher();

    const raised = await failureOf(
      service(store, hasher).login({ email: 'not-an-address', password: 'correct horse battery' }),
    );

    expect(raised?.code).toBe('VALIDATION_ERROR');
    expect(raised?.details?.fields?.map((field) => field.field)).toEqual(['email']);
    expect(store.statements).toEqual([]);
  });

  it('refuses an undeclared property and names it', async () => {
    const store = new FakeStore();
    const hasher = new CountingHasher();

    const raised = await failureOf(
      service(store, hasher).login({
        email: 'ada@example.com',
        password: 'correct horse battery',
        tenantId: 'chosen-by-the-caller',
      }),
    );

    expect(raised?.code).toBe('VALIDATION_ERROR');
    expect(raised?.details?.fields?.map((field) => field.field)).toContain('tenantId');
    expect(store.statements).toEqual([]);
  });
});

describe('the dummy credential', () => {
  it('is longer than the longest password the service accepts', () => {
    expect(DUMMY_PLAINTEXT.length).toBeGreaterThan(PASSWORD_MAX_LENGTH);
  });
});

describe('a store that cannot be reached', () => {
  it('fails the login and issues no token', async () => {
    const store = new FakeStore();
    store.failure = new Error('the connection was refused');
    const hasher = new CountingHasher();
    const tokens = new CountingTokens();

    const raised = await failureOf(
      service(store, hasher, tokens).login({
        email: 'ada@example.com',
        password: 'correct horse battery',
      }),
    );

    expect(raised).toBeInstanceOf(Error);
    expect((raised as ServiceError).code).toBeUndefined();
    expect(tokens.issued).toEqual([]);
    expect(hasher.dummies).toEqual([]);
  });
});
