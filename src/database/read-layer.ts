   
                                                 
  
                                                                                              
                                                                                         
                                                                                        
                                                                                          
         
  
                                                                                      
                                                                                            
                                                           
  
                                                                                             
                                                                                            
                                                                                
   

import type { DatabaseClient } from './database-client';
import { mapRow } from './row-mapper';
import type { ReadColumn, RowMapper } from './row-mapper';

   
                                                                                           
  
                                                                                              
                                                                                            
                             
   
export const TENANT_SCOPED_TABLES = [
  'users',
  'subscriptions',
  'plan_changes',
  'usage_events',
  'usage_reservations',
  'usage_adjustments',
  'usage_days',
  'usage_rollups',
  'reconciliation_issues',
  'alerts',
  'invoices',
  'credit_notes',
  'checkout_sessions',
  'api_keys',
  'audit_events',
] as const;

                                               
export type TenantScopedTable = (typeof TENANT_SCOPED_TABLES)[number];

   
                                       
  
                                                                                        
                     
   
export const CATALOGUE_TABLES = ['plans', 'plan_overage_prices'] as const;

                                         
export type CatalogueTable = (typeof CATALOGUE_TABLES)[number];

export interface ReadStatement {
  readonly text: string;
  readonly values: readonly unknown[];
}

export interface ReadCondition {
  readonly column: string;
  readonly value: unknown;
}

                                                 
export interface ScopedRead {
  readonly conditions?: readonly ReadCondition[];
  readonly groupBy?: readonly string[];
}

                                                           
export interface PageBoundary {
  readonly orderColumn: string;
                                                          
  readonly tieColumn: string;
                                                                                           
  readonly after?: { readonly order: unknown; readonly tie: unknown };
                                         
  readonly limit: number;
     
                                                         
    
                                                                                          
                                                                 
     
  readonly conditions?: readonly ReadCondition[];
     
                                                        
    
                                                                                        
                                                                                     
                                                                                        
                          
     
  readonly ascending?: boolean;
     
                                                           
    
                                                                                                  
                                                                                                    
                                                                                           
     
  readonly includeUnowned?: boolean;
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
    return this.buildScopedStatement(tenantId, table, columns, {});
  }

     
                                                                     
    
                                                                                               
                                                                             
     
  buildScopedStatement(
    tenantId: string,
    table: TenantScopedTable,
    columns: readonly ReadColumn[],
    read: ScopedRead,
  ): ReadStatement {
    const conditions = (read.conditions ?? []).map((condition) => ({
      column: plainName(condition.column),
      value: condition.value,
    }));
    const grouped = (read.groupBy ?? []).map((column) => plainName(column));

    return {
      text: [
        `SELECT ${selectList(columns)} FROM ${table} WHERE tenant_id = $1`,
        ...conditions.map((condition, index) => `AND ${condition.column} = $${index + 2}`),
        ...(grouped.length === 0 ? [] : [`GROUP BY ${grouped.join(', ')}`]),
      ].join(' '),
      values: [tenantId, ...conditions.map((condition) => condition.value)],
    };
  }

                                                                                          
  buildCatalogueStatement(
    columns: readonly ReadColumn[],
    table: CatalogueTable = 'plans',
  ): ReadStatement {
    return { text: `SELECT ${selectList(columns)} FROM ${table}`, values: [] };
  }

     
                                                                        
    
                                                                                                
                                                                                                
                                                                                            
                                                                                    
     
  buildPageStatement(
    tenantId: string,
    table: TenantScopedTable,
    columns: readonly ReadColumn[],
    page: PageBoundary,
  ): ReadStatement {
    const order = plainName(page.orderColumn);
    const tie = plainName(page.tieColumn);
    const after = page.after;
    const conditions = (page.conditions ?? []).map((condition) => ({
      column: plainName(condition.column),
      value: condition.value,
    }));
    const scope =
      page.includeUnowned === true ? '(tenant_id = $1 OR tenant_id IS NULL)' : 'tenant_id = $1';

                                                                                            
                                                                                
    const afterIndex = 2 + conditions.length;
    const limitIndex = afterIndex + (after === undefined ? 0 : 2);
    const ascending = page.ascending === true;
    const comparison = ascending ? '>' : '<';
    const direction = ascending ? 'ASC' : 'DESC';

    return {
      text: [
        `SELECT ${selectList(columns)} FROM ${table} WHERE ${scope}`,
        ...conditions.map((condition, index) => `AND ${condition.column} = $${index + 2}`),
        ...(after === undefined
          ? []
          : [`AND (${order}, ${tie}) ${comparison} ($${afterIndex}, $${afterIndex + 1})`]),
        `ORDER BY ${order} ${direction}, ${tie} ${direction}`,
        `LIMIT $${limitIndex}`,
      ].join(' '),
      values: [
        tenantId,
        ...conditions.map((condition) => condition.value),
        ...(after === undefined ? [] : [after.order, after.tie]),
        page.limit,
      ],
    };
  }

     
                           
    
                                                                                            
                                                            
     
  async list<C extends readonly ReadColumn[], T>(
    tenantId: string,
    table: TenantScopedTable,
    columns: C,
    map: RowMapper<C, T>,
  ): Promise<T[]> {
    return this.listScoped(tenantId, table, columns, {}, map);
  }

     
                                                       
    
                                                                                            
                                                            
     
  async listScoped<C extends readonly ReadColumn[], T>(
    tenantId: string,
    table: TenantScopedTable,
    columns: C,
    read: ScopedRead,
    map: RowMapper<C, T>,
  ): Promise<T[]> {
    const statement = this.buildScopedStatement(tenantId, table, columns, read);
    const answer = await this.client.query(statement.text, statement.values);
    return answer.rows.map((row) => mapRow(row, columns, map));
  }

  async catalogue<C extends readonly ReadColumn[], T>(
    columns: C,
    map: RowMapper<C, T>,
    table: CatalogueTable = 'plans',
  ): Promise<T[]> {
    const statement = this.buildCatalogueStatement(columns, table);
    const answer = await this.client.query(statement.text, statement.values);
    return answer.rows.map((row) => mapRow(row, columns, map));
  }

     
                                                     
    
                                                                                             
                                                                                            
                                                                                                
            
     
  async listPage<C extends readonly ReadColumn[], T>(
    tenantId: string,
    table: TenantScopedTable,
    columns: C,
    page: PageBoundary,
    map: RowMapper<C, T>,
  ): Promise<T[]> {
    const statement = this.buildPageStatement(tenantId, table, columns, page);
    const answer = await this.client.query(statement.text, statement.values);
    return answer.rows.map((row) => mapRow(row, columns, map));
  }

     
                                                                             
    
                                                                                               
                                                                                                
                                                                                              
    
                                                                                               
                                                                                               
     
  async lockSubscription(tenantId: string): Promise<boolean> {
    const answer = await this.client.query(
      'SELECT id FROM subscriptions WHERE tenant_id = $1 FOR UPDATE',
      [tenantId],
    );
    return answer.rowCount > 0;
  }
}

                                                                                              
function selectList(columns: readonly ReadColumn[]): string {
  if (columns.length === 0) {
    throw new ReadShapeError('(none)', 'a read must name at least one column');
  }
  return columns
    .map((column) => {
      const name = plainName(column.name);
                                                                                         
                                                                                       
      return column.aggregate === 'sum'
        ? `CAST(COALESCE(SUM(${name}), 0) AS bigint) AS ${name}`
        : name;
    })
    .join(', ');
}

                                                                                               
function plainName(column: string): string {
  if (!COLUMN_NAME.test(column)) {
    throw new ReadShapeError(column, 'is not a plain column name');
  }
  return column;
}
