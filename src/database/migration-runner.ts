import type { DatabaseClient, QueryResult, Transaction } from './database-client';
import type { Migration } from './migrations';

   
                        
  
                                                                                            
                                                                                            
                                                                                          
                                                                                      
                                                 
  
                                                                                          
                                                                                        
   

                                                                  
const LOCK_NAME = 'meterline migrations';

                                                    
const RECORD_TABLE = 'schema_migrations';

                                           
const RECORD_TABLE_STATEMENT = `CREATE TABLE IF NOT EXISTS ${RECORD_TABLE} (
  version    text        PRIMARY KEY,
  checksum   text        NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
)`;

                                          
export class MigrationRefused extends Error {
  constructor(
    readonly version: string,
    readonly reason: string,
  ) {
    super(`${version}: ${reason}`);
    this.name = 'MigrationRefused';
  }
}

export interface MigrationOutcome {
  readonly applied: readonly string[];
  readonly alreadyApplied: readonly string[];
}

export interface SchemaStatus {
                                                  
  readonly recorded: readonly string[];
  readonly expected: readonly string[];
                                                                         
  readonly pending: readonly string[];
                                                                         
  readonly changed: readonly string[];
                                                         
  readonly unknown: readonly string[];
}

                                                                  
type Queries = Pick<Transaction, 'query'>;

export class MigrationRunner {
  constructor(
    private readonly database: DatabaseClient,
    private readonly migrations: readonly Migration[],
  ) {}

     
                                              
    
                                                                                           
                                                      
     
  async apply(): Promise<MigrationOutcome> {
    return this.database.withConnection(async (connection) => {
      await connection.query('SELECT pg_advisory_lock(hashtext($1)::bigint)', [LOCK_NAME]);
      try {
        return await this.applyPending(connection);
      } finally {
        await connection.query('SELECT pg_advisory_unlock(hashtext($1)::bigint)', [LOCK_NAME]);
      }
    });
  }

     
                                                  
    
                                                                                          
                                                                                     
                                                       
     
  async status(): Promise<SchemaStatus> {
    const recorded = await this.readRecorded(this.database);
    const expected = this.migrations.map((migration) => migration.version);

    const pending: string[] = [];
    const changed: string[] = [];
    for (const migration of this.migrations) {
      const row = recorded.get(migration.version);
      if (row === undefined) {
        pending.push(migration.version);
      } else if (row.checksum !== migration.checksum) {
        changed.push(migration.version);
      }
    }

    const unknown = [...recorded.keys()].filter((version) => !expected.includes(version));

    return { recorded: [...recorded.keys()], expected, pending, changed, unknown };
  }

                                                                         
  private async applyPending(connection: Transaction): Promise<MigrationOutcome> {
    await connection.query(RECORD_TABLE_STATEMENT);
    const recorded = await this.readRecorded(connection);

                                                                                         
                                                
    for (const migration of this.migrations) {
      const row = recorded.get(migration.version);
      if (row !== undefined && row.checksum !== migration.checksum) {
        throw new MigrationRefused(
          migration.version,
          `the recorded checksum ${row.checksum} does not match the migration's ${migration.checksum}.`,
        );
      }
    }
    for (const version of recorded.keys()) {
      if (!this.migrations.some((migration) => migration.version === version)) {
        throw new MigrationRefused(
          version,
          'the database has recorded it and the set no longer holds it.',
        );
      }
    }

    const applied: string[] = [];
    const alreadyApplied: string[] = [];

    for (const migration of this.migrations) {
      if (recorded.has(migration.version)) {
        alreadyApplied.push(migration.version);
        continue;
      }

      try {
        await connection.transaction(async (tx) => {
          await tx.query(migration.content);
          await tx.query(`INSERT INTO ${RECORD_TABLE} (version, checksum) VALUES ($1, $2)`, [
            migration.version,
            migration.checksum,
          ]);
        });
      } catch (error) {
        throw new MigrationRefused(
          migration.version,
          error instanceof Error ? error.message : String(error),
        );
      }
      applied.push(migration.version);
    }

    return { applied, alreadyApplied };
  }

                                                                     
  private async readRecorded(
    connection: Queries,
  ): Promise<Map<string, { readonly checksum: string }>> {
    const present: QueryResult = await connection.query(
      "SELECT to_regclass('public.schema_migrations') IS NOT NULL AS present",
    );
    if (present.rows[0]?.['present'] !== true) {
      return new Map();
    }

    const rows = await connection.query(
      `SELECT version, checksum FROM ${RECORD_TABLE} ORDER BY version`,
    );
    return new Map(
      rows.rows.map((row) => [String(row['version']), { checksum: String(row['checksum']) }]),
    );
  }
}
