import { AsyncLocalStorage } from 'node:async_hooks';
import { Pool } from 'pg';
import type { PoolClient, QueryResult as DriverResult } from 'pg';
import { convertWideIntegers } from './exact-integer';

   
                       
  
                                                                                        
                                                                                         
                           
  
                                                                                      
                                                                                         
                                  
  
                                                                                          
                                                                                         
                           
   

                                                                       
export const CONNECTION_TIMEOUT_MS = 5_000;

                                                                       
export const IDLE_TIMEOUT_MS = 10_000;

                                                        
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
    const enclosing = this.context.getStore();
    if (enclosing !== undefined) {
      return enclosing.query(text, values);
    }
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
      return await this.begin(client, work);
    } finally {
      client.release();
    }
  }

     
                                                                               
    
                                                                                         
                                                                                              
                                          
     
  async withConnection<T>(work: (connection: Transaction) => Promise<T>): Promise<T> {
    this.assertOpen();

    const client = await this.pool.connect();
    try {
      return await work({
        query: (text, values) => this.run(client, text, values ?? []),
        transaction: (nested) => this.begin(client, nested),
      });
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

  private async begin<T>(client: PoolClient, work: (tx: Transaction) => Promise<T>): Promise<T> {
    await client.query('BEGIN');
    const tx = this.capability(client);
    try {
      const result = await this.context.run(tx, () => work(tx));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    }
  }

  private async run(
    target: Pool | PoolClient,
    text: string,
    values: readonly unknown[],
  ): Promise<QueryResult> {
    const answer = (await target.query(text, [...values])) as DriverResult | DriverResult[];
                                                                                            
                                                                                         
                                                                                     
    const result = Array.isArray(answer) ? answer.at(-1) : answer;
    if (result === undefined) {
      return { rows: [], rowCount: 0 };
    }
    return {
      rows: convertWideIntegers(result.rows as readonly Record<string, unknown>[], result.fields),
      rowCount: result.rowCount ?? 0,
    };
  }

  private assertOpen(): void {
    if (this.closed) {
      throw new DatabaseClosedError();
    }
  }
}
