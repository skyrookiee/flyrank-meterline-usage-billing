   
                                                         
  
                                                                                            
                                                                                         
                                                                                           
                                                                                        
                               
   

import { readAmount } from './exact-integer';

export type ColumnKind =
  | 'text'
  | 'uuid'
  | 'integer'
  | 'amount'
  | 'optional_amount'
  | 'timestamp'
  | 'boolean'
  | 'json'
  | 'optional_text'
  | 'optional_json'
  | 'optional_timestamp'
  | 'text_array';

                                                                
export interface ReadColumn {
  readonly name: string;
  readonly kind: ColumnKind;
                                                                      
  readonly aggregate?: 'sum';
}

interface ValueByKind {
  readonly text: string;
  readonly uuid: string;
  readonly integer: number;
  readonly amount: number;
  readonly optional_amount: number | null;
  readonly timestamp: Date;
  readonly boolean: boolean;
  readonly json: Record<string, unknown>;
  readonly optional_text: string | null;
  readonly optional_json: Record<string, unknown> | null;
  readonly optional_timestamp: Date | null;
  readonly text_array: string[];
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
  if (value === null && !isOptional(column.kind)) {
    throw new RowShapeError(column.name, 'is null');
  }

  switch (column.kind) {
    case 'text':
    case 'uuid':
      return textOf(value, column.name);
    case 'integer':
    case 'amount':
                                                                             
      return readAmount(row, column.name, 'may be negative');
    case 'optional_amount':
      if (value === null) {
        return null;
      }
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
    case 'json':
      return objectOf(value, column.name);
    case 'optional_text':
      return value === null ? null : textOf(value, column.name);
    case 'optional_json':
      return value === null ? null : objectOf(value, column.name);
    case 'optional_timestamp':
      if (value === null) {
        return null;
      }
      if (!(value instanceof Date)) {
        throw new RowShapeError(column.name, 'is not a timestamp');
      }
      return value;
    case 'text_array':
      return arrayOf(value, column.name);
  }
}

                                                                      
function arrayOf(value: unknown, name: string): string[] {
  if (!Array.isArray(value)) {
    throw new RowShapeError(name, 'is not an array');
  }
  return value.map((item) => {
    if (typeof item !== 'string') {
      throw new RowShapeError(name, 'is not an array of text');
    }
    return item;
  });
}

function isOptional(kind: ColumnKind): boolean {
  return (
    kind === 'optional_text' ||
    kind === 'optional_json' ||
    kind === 'optional_timestamp' ||
    kind === 'optional_amount'
  );
}

                                                                                     
function textOf(value: unknown, column: string): string {
  if (typeof value !== 'string') {
    throw new RowShapeError(column, 'is not text');
  }
  return value;
}

                                                                                       
function objectOf(value: unknown, column: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new RowShapeError(column, 'is not an object');
  }
  return value as Record<string, unknown>;
}
