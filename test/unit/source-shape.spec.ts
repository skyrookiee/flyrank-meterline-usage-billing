import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

   
                            
  
                                                                                           
                                                                                           
                                                                                        
                       
  
                                                                                 
   

const SOURCE = join(__dirname, '..', '..', 'src');
const CEILING = 400;

const KNOWN_LARGE = ['config/contract-rules.ts', 'documents/pdf.ts'] as const;

describe('the source shape', () => {
  it('keeps every file below the ceiling except the named ones', () => {
    const over = sourceFiles(SOURCE)
      .map((file) => ({
        file: relative(SOURCE, file).replaceAll('\\', '/'),
        lines: readFileSync(file, 'utf8').split('\n').length,
      }))
      .filter((entry) => entry.lines > CEILING)
      .map((entry) => entry.file)
      .sort();

    console.log('the files above the ceiling', over);

    expect(over).toEqual([...KNOWN_LARGE].sort());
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
