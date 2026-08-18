   
                                                         
  
                                                                                            
                                                                                         
                                                                                           
                                                                                        
                               
   

import { readAmount } from './exact-integer';

export type ColumnKind = 'text' | 'uuid' | 'integer' | 'amount' | 'timestamp' | 'boolean';

                                                                
export interface ReadColumn {
  readonly name: string;
  readonly kind: ColumnKind;
}

interface ValueByKind {
  readonly text: string;
  readonly uuid: string;
  readonly integer: number;
  readonly amount: number;
  readonly timestamp: Date;
  readonly boolean: boolean;
}

export type ColumnValue<K extends ColumnKind> = ValueByKind[K];

type KindOf<C extends ReadColumn, K extends string> = C extends ReadColumn
  ? C extends { name: K; kind: infer Kind extends ColumnKind }
    ? Kind
    : never
  : never;

                                                                           
export type ReadValues<C extends readonly ReadColumn[]> = {
  readonly [K in C[number]['name']]: ColumnValue<KindOf<C[number], K>>;
};

                                                    
export type RowMapper<C extends readonly ReadColumn[], T> = (values: ReadValues<C>) => T;

                                                             
export class RowShapeError extends Error {
  constructor(
    readonly column: string,
    readonly reason: string,
  ) {
    super(`The row does not match the shape the read declared: '${column}' ${reason}.`);
    this.name = 'RowShapeError';
  }
}

   
                                                      
  
                                                                                            
                                                                                             
                                                             
   
export function mapRow<C extends readonly ReadColumn[], T>(
  row: Readonly<Record<string, unknown>>,
  columns: C,
  map: RowMapper<C, T>,
): T {
  const values: Record<string, unknown> = {};
  for (const column of columns) {
    values[column.name] = guard(row, column);
  }
                                                                                         
                                           
  return map(values as ReadValues<C>);
}

                                                                           
function guard(row: Readonly<Record<string, unknown>>, column: ReadColumn): unknown {
  if (!(column.name in row)) {
    throw new RowShapeError(column.name, 'is not in the row');
  }
  const value = row[column.name];
  if (value === null) {
    throw new RowShapeError(column.name, 'is null');
  }

  switch (column.kind) {
    case 'text':
    case 'uuid':
      if (typeof value !== 'string') {
        throw new RowShapeError(column.name, 'is not text');
      }
      return value;
    case 'integer':
    case 'amount':
                                                                             
      return readAmount(row, column.name, 'may be negative');
    case 'timestamp':
      if (!(value instanceof Date)) {
        throw new RowShapeError(column.name, 'is not a timestamp');
      }
      return value;
    case 'boolean':
      if (typeof value !== 'boolean') {
        throw new RowShapeError(column.name, 'is not a boolean');
      }
      return value;
  }
}
