import { AsyncLocalStorage } from 'node:async_hooks';
import { Pool, types } from 'pg';
import type { PoolClient } from 'pg';
import { BIGINT_TYPE_ID, readExactInteger } from './exact-integer';

   
                       
  
                                                                                        
                                                                                         
                           
  
                                                                                      
                                                                                         
                                  
  
                                                                                          
                                                                                         
                           
   

                                                                       
export const CONNECTION_TIMEOUT_MS = 5_000;

                                                                       
export const IDLE_TIMEOUT_MS = 10_000;

                                                                                   
types.setTypeParser(BIGINT_TYPE_ID, readExactInteger);

                                                        
export class DatabaseClosedError extends Error {
  constructor() {
    super('The database pool is closed.');
    this.name = 'DatabaseClosedError';
  }
}

export interface QueryResult {
  readonly rows: readonly Record<string, unknown>[];
  readonly rowCount: number;
}

export interface Transaction {
  query(text: string, values?: readonly unknown[]): Promise<QueryResult>;
     
                                         
    
                                                                                        
                                                                                    
     
  transaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
}

export interface DatabaseOptions {
  readonly url: string;
  readonly maxConnections: number;
                                                              
  readonly statementTimeoutMs: number;
}

export class DatabaseClient {
  private readonly pool: Pool;
  private readonly context = new AsyncLocalStorage<Transaction>();
  private closed = false;

  constructor(options: DatabaseOptions) {
    this.pool = new Pool({
      connectionString: options.url,
      max: options.maxConnections,
      connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
      idleTimeoutMillis: IDLE_TIMEOUT_MS,
      statement_timeout: options.statementTimeoutMs,
    });
  }

  async query(text: string, values: readonly unknown[] = []): Promise<QueryResult> {
    this.assertOpen();
    return this.run(this.pool, text, values);
  }

     
                                              
    
                                                                                         
                                                                                         
                                                                 
     
  async transaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    this.assertOpen();

    const enclosing = this.context.getStore();
    if (enclosing !== undefined) {
      return work(enclosing);
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const tx = this.capability(client);
      const result = await this.context.run(tx, () => work(tx));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async probe(): Promise<number> {
    const startedAt = process.hrtime.bigint();
    await this.query('SELECT 1');
    return Math.round(Number(process.hrtime.bigint() - startedAt) / 1_000_000);
  }

  async close(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;
    await this.pool.end();
  }

                                                        
  async onModuleDestroy(): Promise<void> {
    await this.close();
  }

  private capability(client: PoolClient): Transaction {
    return {
      query: (text, values) => this.run(client, text, values ?? []),
      transaction: (work) => this.transaction(work),
    };
  }

  private async run(
    target: Pool | PoolClient,
    text: string,
    values: readonly unknown[],
  ): Promise<QueryResult> {
    const result = await target.query(text, [...values]);
    return {
      rows: result.rows as readonly Record<string, unknown>[],
      rowCount: result.rowCount ?? 0,
    };
  }

  private assertOpen(): void {
    if (this.closed) {
      throw new DatabaseClosedError();
    }
  }
}
