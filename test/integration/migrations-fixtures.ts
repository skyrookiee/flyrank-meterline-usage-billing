   
                                                          
  
                                                                                   
          
   

import { mkdtempSync } from 'node:fs';
import { rmSync } from 'node:fs';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

   
                                                
  
                                                                                          
                                                                                             
                                
   

export const FIRST = 'CREATE TABLE meterline_first (id integer PRIMARY KEY, cost bigint NOT NULL);';
export const SECOND = 'CREATE TABLE meterline_second (id integer PRIMARY KEY);';
export const THIRD = 'CREATE TABLE meterline_third (id integer PRIMARY KEY);';
export const BROKEN = `${THIRD}\nCREATE TABLE meterline_broken (id integer PRIMARY KEY);\nTHIS IS NOT SQL;`;

export const MANY = `CREATE TABLE meterline_many (id integer PRIMARY KEY);
CREATE INDEX meterline_many_id ON meterline_many (id);
CREATE TABLE meterline_many_other (id integer PRIMARY KEY);
`;

const directories: string[] = [];

afterAll(() => {
  for (const directory of directories) {
    rmSync(directory, { recursive: true, force: true });
  }
});

export function storeOf(files: Record<string, string>): string {
  const directory = mkdtempSync(join(tmpdir(), 'meterline-store-'));
  directories.push(directory);
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(directory, name), content, 'utf8');
  }
  return directory;
}
