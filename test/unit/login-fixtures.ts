   
                                                    
  
                                                                                  
   

import type { ServiceError } from '../../src/errors/service-error';
import type { QueryResult } from '../../src/database/database-client';
import { DatabaseClient } from '../../src/database/database-client';
import { ReadLayer } from '../../src/database/read-layer';
import { LoginService } from '../../src/identity/login';
import { TenantStateReader } from '../../src/identity/tenant-state';

   
                                                                 
  
                                                                                         
                                                                                             
                                                                                          
   

                                                   
export interface StoredUser {
  readonly [key: string]: unknown;
  readonly id: string;
  readonly tenant_id: string;
  readonly email: string;
  readonly password_hash: string;
  readonly role: string;
}

   
                                        
  
                                                                                            
                                                                                             
                             
   
export class FakeStore {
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

   
                                                         
  
                                                                                              
                                                     
   
export class CountingHasher {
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

                                                                                             
export class CountingTokens {
  readonly issued: { readonly userId: string; readonly tenantId: string; readonly role: string }[] =
    [];

  issue(userId: string, tenantId: string, role: string): { token: string; expiresIn: number } {
    this.issued.push({ userId, tenantId, role });
    return { token: `token-of-${userId}-${tenantId}-${role}`, expiresIn: 86_400 };
  }
}

   
                                  
  
                                                                                           
                                           
   
export function unusedStates(): TenantStateReader {
  const database = new DatabaseClient({
    url: 'postgresql://meterline:a-password@127.0.0.1:5432/meterline',
    maxConnections: 1,
    statementTimeoutMs: 30_000,
  });
  return new TenantStateReader(database, new ReadLayer(database));
}

                                                                       
export function service(
  store: FakeStore,
  hasher: CountingHasher,
  tokens: CountingTokens = new CountingTokens(),
): LoginService {
  return new LoginService(store, unusedStates(), hasher, tokens);
}

export async function failureOf(work: Promise<unknown>): Promise<ServiceError | undefined> {
  return work.then(
    () => undefined,
    (error: unknown) => error as ServiceError,
  );
}
