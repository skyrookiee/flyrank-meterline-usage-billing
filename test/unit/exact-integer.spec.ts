import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import {
  MAX_EXACT_INTEGER,
  NegativeAmount,
  NotAnInteger,
  WideIntegerOutOfRange,
  WrongColumnType,
  convertWideIntegers,
  multiplyExact,
  readAmount,
  readExactInteger,
} from '../../src/database/exact-integer';

   
                                                           
  
                                                                                      
                                                                                  
                                                                                   
   

const SOURCE_ROOT = join(__dirname, '..', '..', 'src');

describe('the exact integer guard', () => {
  it('reads a 64-bit integer as an exact number', () => {
    const value = readExactInteger('30', 'cost');

    expect(value).toBe(30);
    expect(typeof value).toBe('number');
    expect(Number.isSafeInteger(value)).toBe(true);
  });

  it('accepts the largest exactly representable integer, because the bound is inclusive', () => {
    expect(readExactInteger(String(MAX_EXACT_INTEGER), 'cost')).toBe(MAX_EXACT_INTEGER);
    expect(MAX_EXACT_INTEGER).toBe(9007199254740991);
    console.log(`the bound: ${MAX_EXACT_INTEGER} is accepted`);
  });

  it('refuses one more than the largest exactly representable integer', () => {
    expect(() => readExactInteger(String(MAX_EXACT_INTEGER + 1), 'cost')).toThrow(
      WideIntegerOutOfRange,
    );
    console.log(`the bound: ${MAX_EXACT_INTEGER + 1} is refused`);
  });

  it('refuses a value that is not a number instead of inventing one', () => {
    for (const raw of ['not-a-number', '', ' ', '12.50', '1e3']) {
      expect(() => readExactInteger(raw, 'cost')).toThrow(NotAnInteger);
    }
    expect(() => readExactInteger(null, 'cost')).toThrow(NotAnInteger);
    expect(() => readExactInteger(true, 'cost')).toThrow(NotAnInteger);
  });

  it('refuses a column that is not a wide integer through the monetary mapping', () => {
    const row = { amount: '12.50', flag: true, moment: new Date(0) };

    expect(() => readAmount(row, 'amount', 'never negative')).toThrow(WrongColumnType);
    expect(() => readAmount(row, 'flag', 'never negative')).toThrow(WrongColumnType);
    expect(() => readAmount(row, 'moment', 'never negative')).toThrow(WrongColumnType);
  });

  it('does not coerce a value of the wrong type into a number', () => {
    const row = { amount: '12.50' };

    let raised: Error | undefined;
    try {
      readAmount(row, 'amount', 'never negative');
    } catch (error) {
      raised = error as Error;
    }

    expect(raised).toBeInstanceOf(WrongColumnType);
    expect(raised?.message).toContain('string');
    expect(raised?.message).not.toContain('12.50');
  });

  it('refuses a negative value where the rule forbids one', () => {
    expect(() => readAmount({ cost: -1 }, 'cost', 'never negative')).toThrow(NegativeAmount);
    expect(() => readAmount({ quantity: -30 }, 'quantity', 'never negative')).toThrow(
      NegativeAmount,
    );
  });

  it('allows a negative value in a column the rule does not cover', () => {
    expect(readAmount({ delta: -1 }, 'delta', 'may be negative')).toBe(-1);
  });

  it('guards a product of two guarded values again', () => {
    expect(multiplyExact(30, 100_000, 'cost')).toBe(3_000_000);
    expect(() => multiplyExact(MAX_EXACT_INTEGER, 2, 'cost')).toThrow(WideIntegerOutOfRange);
  });

  it('makes every refusal name the rule, the column and the type, and leak nothing', () => {
    const refusals = [
      () => readExactInteger('not-a-number', 'cost'),
      () => readExactInteger(String(MAX_EXACT_INTEGER + 1), 'cost'),
      () => readAmount({ cost: -1 }, 'cost', 'never negative'),
      () => readAmount({ cost: '12.50' }, 'cost', 'never negative'),
    ];

    for (const refuse of refusals) {
      let raised: Error | undefined;
      try {
        refuse();
      } catch (error) {
        raised = error as Error;
      }

      expect(raised).toBeInstanceOf(Error);
      expect(raised?.name).not.toBe('Error');
      expect(raised?.message).toContain('cost');
      expect(raised?.message).not.toMatch(/postgres|password|127\.0\.0\.1|5432/);
    }
  });

  it('leaves a wide integer column that holds nothing as nothing', () => {
    const converted = convertWideIntegers(
      [{ id: 'a', used: '30', limit: null }],
      [
        { name: 'id', dataTypeID: 25 },
        { name: 'used', dataTypeID: 20 },
        { name: 'limit', dataTypeID: 20 },
      ],
    );

    console.log('the row with a column that holds nothing', converted);

    expect(converted[0]).toEqual({ id: 'a', used: 30, limit: null });
  });

  it('keeps the refused value out of the refusal', () => {
    const raw = String(MAX_EXACT_INTEGER + 1);

    let raised: Error | undefined;
    try {
      readExactInteger(raw, 'cost');
    } catch (error) {
      raised = error as Error;
    }

    expect(raised).toBeInstanceOf(WideIntegerOutOfRange);
    expect(raised?.message).not.toContain(raw);
  });

  it('has one door to the database, so the raw representation is interpreted once', () => {
    const files = sourceFiles(SOURCE_ROOT);

    const importers = files.filter((file) => /from ['"]pg['"]/.test(readFileSync(file, 'utf8')));
    expect(importers.map(nameOf)).toEqual(['database/database-client.ts']);

    const interpreters = files.filter((file) =>
      /\breadExactInteger\(/.test(readFileSync(file, 'utf8')),
    );
    expect(interpreters.map(nameOf)).toEqual(['database/exact-integer.ts']);
  });
});

function sourceFiles(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      found.push(...sourceFiles(path));
    } else if (entry.endsWith('.ts')) {
      found.push(path);
    }
  }
  return found;
}

function nameOf(file: string): string {
  return relative(SOURCE_ROOT, file).split(sep).join('/');
}
