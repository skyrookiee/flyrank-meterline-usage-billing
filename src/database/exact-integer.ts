   
                                                          
  
                                                                                             
                                                                                       
                                                                                          
  
                                                                                               
                                                                                         
                                                                                         
                                         
   

                                                          
export const MAX_EXACT_INTEGER = Number.MAX_SAFE_INTEGER;

                                                         
export const BIGINT_TYPE_ID = 20;

                                         
export type AmountRule = 'never negative' | 'may be negative';

                                    
export class NotAnInteger extends Error {
  constructor(
    readonly column: string,
    readonly valueType: string,
  ) {
    super(`The value of column '${column}' is not a number (type: ${valueType}).`);
    this.name = 'NotAnInteger';
  }
}

export class WideIntegerOutOfRange extends Error {
  constructor(
    readonly column: string,
    readonly valueType: string,
  ) {
    super(
      `The value of column '${column}' is beyond the range of exact representation (type: ${valueType}).`,
    );
    this.name = 'WideIntegerOutOfRange';
  }
}

export class NegativeAmount extends Error {
  constructor(
    readonly column: string,
    readonly valueType: string,
  ) {
    super(
      `The value of column '${column}' is negative, and its rule forbids a negative value (type: ${valueType}).`,
    );
    this.name = 'NegativeAmount';
  }
}

                                                   
export class WrongColumnType extends Error {
  constructor(
    readonly column: string,
    readonly valueType: string,
  ) {
    super(`The value of column '${column}' is not a 64-bit integer (type: ${valueType}).`);
    this.name = 'WrongColumnType';
  }
}

const INTEGER_TEXT = /^[+-]?\d+$/;

   
                                                                                      
  
                                                                                            
                                                                                          
                                                                          
   
export function readExactInteger(raw: unknown, column: string): number {
  if (typeof raw !== 'string') {
    throw new NotAnInteger(column, typeName(raw));
  }
  if (!INTEGER_TEXT.test(raw)) {
    throw new NotAnInteger(column, 'text');
  }

  const value = Number(raw);
  if (!Number.isSafeInteger(value)) {
    throw new WideIntegerOutOfRange(column, 'text');
  }
  return value;
}

   
                                        
  
                                                                                           
                                                                                         
                                                                                         
                                       
   
export function readAmount(
  row: Readonly<Record<string, unknown>>,
  column: string,
  rule: AmountRule,
): number {
  const value = row[column];
  if (typeof value !== 'number') {
    throw new WrongColumnType(column, typeName(value));
  }
  if (!Number.isSafeInteger(value)) {
    throw new WideIntegerOutOfRange(column, 'number');
  }
  if (rule === 'never negative' && value < 0) {
    throw new NegativeAmount(column, 'number');
  }
  return value;
}

   
                                        
  
                                                                                             
                                                                          
   
export function multiplyExact(left: number, right: number, column: string): number {
  const product = left * right;
  if (!Number.isSafeInteger(product)) {
    throw new WideIntegerOutOfRange(column, 'number');
  }
  return product;
}

                                        
export interface ResultColumn {
  readonly name: string;
  readonly dataTypeID: number;
}

   
                                                    
  
                                                                                             
                           
  
                                                                                             
                                                                                              
                                                                                             
                  
   
export function convertWideIntegers(
  rows: readonly Record<string, unknown>[],
  columns: readonly ResultColumn[],
): Record<string, unknown>[] {
  const wide = columns.filter((column) => column.dataTypeID === BIGINT_TYPE_ID);
  if (wide.length === 0) {
    return [...rows];
  }

  return rows.map((row) => {
    const converted = { ...row };
    for (const column of wide) {
      if (converted[column.name] === null) {
        continue;
      }
      converted[column.name] = readExactInteger(converted[column.name], column.name);
    }
    return converted;
  });
}

                                                                      
function typeName(value: unknown): string {
  if (value === null) {
    return 'null';
  }
  if (value instanceof Date) {
    return 'date';
  }
  return typeof value;
}
