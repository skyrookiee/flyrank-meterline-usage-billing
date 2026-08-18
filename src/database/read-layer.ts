   
                                                 
  
                                                                                              
                                                                                         
                                                                                        
                                                                                          
         
  
                                                                                      
                                                                                            
                                                           
  
                                                                                             
                                                                                            
                                                                                
   

import type { DatabaseClient } from './database-client';
import { mapRow } from './row-mapper';
import type { ReadColumn, RowMapper } from './row-mapper';

   
                                                                                           
  
                                                                                              
                                                                                            
                             
   
export const TENANT_SCOPED_TABLES = [
  'users',
  'subscriptions',
  'usage_events',
  'usage_rollups',
  'reconciliation_issues',
  'alerts',
] as const;

                                               
export type TenantScopedTable = (typeof TENANT_SCOPED_TABLES)[number];

export interface ReadStatement {
  readonly text: string;
  readonly values: readonly unknown[];
}

                                                          
export class ReadShapeError extends Error {
  constructor(
    readonly column: string,
    readonly reason: string,
  ) {
    super(`The read cannot be built: '${column}' ${reason}.`);
    this.name = 'ReadShapeError';
  }
}

                                                                                               
const COLUMN_NAME = /^[a-z_][a-z0-9_]*$/;

export class ReadLayer {
  constructor(private readonly client: DatabaseClient) {}

     
                                              
    
                                                                                              
                                                     
     
  buildStatement(
    tenantId: string,
    table: TenantScopedTable,
    columns: readonly ReadColumn[],
  ): ReadStatement {
    return {
      text: `SELECT ${selectList(columns)} FROM ${table} WHERE tenant_id = $1`,
      values: [tenantId],
    };
  }

                                                                                          
  buildCatalogueStatement(columns: readonly ReadColumn[]): ReadStatement {
    return { text: `SELECT ${selectList(columns)} FROM plans`, values: [] };
  }

     
                           
    
                                                                                            
                                                            
     
  async list<C extends readonly ReadColumn[], T>(
    tenantId: string,
    table: TenantScopedTable,
    columns: C,
    map: RowMapper<C, T>,
  ): Promise<T[]> {
    const statement = this.buildStatement(tenantId, table, columns);
    const answer = await this.client.query(statement.text, statement.values);
    return answer.rows.map((row) => mapRow(row, columns, map));
  }

  async catalogue<C extends readonly ReadColumn[], T>(
    columns: C,
    map: RowMapper<C, T>,
  ): Promise<T[]> {
    const statement = this.buildCatalogueStatement(columns);
    const answer = await this.client.query(statement.text, statement.values);
    return answer.rows.map((row) => mapRow(row, columns, map));
  }
}

                                                                                              
function selectList(columns: readonly ReadColumn[]): string {
  if (columns.length === 0) {
    throw new ReadShapeError('(none)', 'a read must name at least one column');
  }
  return columns
    .map((column) => {
      if (!COLUMN_NAME.test(column.name)) {
        throw new ReadShapeError(column.name, 'is not a plain column name');
      }
      return column.name;
    })
    .join(', ');
}
