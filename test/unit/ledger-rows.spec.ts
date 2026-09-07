import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { UsageLedger } from '../../src/metering/usage-ledger';

   
                           
  
                                                                                         
                                                                                        
                                                            
   

const applicationDirectory = resolve(__dirname, '..', '..');

describe("the usage ledger's rows", () => {
  it('UT-OPS-24 offers the rows through the ledger it always did', () => {
    console.log('the ledger', typeof UsageLedger);

    expect(typeof UsageLedger).toBe('function');
  });

  it('UT-OPS-24 keeps the rows in a module of their own', () => {
    const ledger = readFileSync(
      join(applicationDirectory, 'src', 'metering', 'usage-ledger.ts'),
      'utf8',
    );
    const rows = readFileSync(
      join(applicationDirectory, 'src', 'metering', 'usage-ledger-rows.ts'),
      'utf8',
    );

    console.log('the rows module', rows.slice(0, 260));

    expect(rows).toContain('export function buildEvent');
    expect(rows).toContain('export const EVENT_COLUMNS');
    expect(ledger).toContain("} from './usage-ledger-rows';");
  });

  it("UT-OPS-24 keeps the ledger under the project's own line limit", () => {
    const ledger = readFileSync(
      join(applicationDirectory, 'src', 'metering', 'usage-ledger.ts'),
      'utf8',
    );
    const lines = ledger.split('\n').length;

    console.log('the ledger', lines, 'lines');

    expect(lines).toBeLessThan(300);
  });
});
