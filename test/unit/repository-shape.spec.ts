import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                                         
  
                                                                                         
                                                                                           
                                                                                        
                       
   

const REPOSITORY = resolve(__dirname, '..', '..');

                                                                                  
const DIRECTORIES = [
  { name: '.github', holds: 'the workflows the repository declares' },
  { name: 'db', holds: 'the migrations the database is built from' },
  { name: 'demo', holds: 'the demonstration the pack shows' },
  { name: 'scripts', holds: 'the commands an operator runs' },
  { name: 'src', holds: 'the service itself' },
  { name: 'test', holds: 'the cases that prove it' },
];

   
                                                                       
  
                                                                                          
                                                                                         
                                                             
   
const ENVIRONMENT = ['.git', 'node_modules', 'dist', 'coverage'];

const PROJECT = DIRECTORIES.map((directory) => directory.name);

describe('the shape of the tree', () => {
  it('UT-OPS-28 holds every directory it claims', () => {
    for (const directory of DIRECTORIES) {
      console.log('the directory', directory.name, directory.holds);

      expect(existsSync(join(REPOSITORY, directory.name))).toBe(true);
    }
  });

  it('UT-OPS-28 holds no directory it does not account for', () => {
    const known = new Set([...PROJECT, ...ENVIRONMENT]);

    const unaccounted = readdirSync(REPOSITORY, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => !known.has(name))
      .sort();

    console.log('the directories at the root that nobody accounts for', unaccounted);

    expect(unaccounted).toEqual([]);
  });

  it('UT-OPS-28 holds no repository of its own inside a directory', () => {
    const nested = PROJECT.filter((directory) => existsSync(join(REPOSITORY, directory, '.git')));

    console.log('the directories that hold a repository of their own', nested);

    expect(nested).toEqual([]);
  });

  it('UT-OPS-28 holds no output of a run anywhere in the tree', () => {
    const stray: string[] = [];

    for (const directory of PROJECT) {
      for (const entry of readdirSync(join(REPOSITORY, directory), {
        recursive: true,
        withFileTypes: true,
      })) {
        if (entry.isFile() && entry.name.endsWith('.txt')) {
          stray.push(entry.name);
        }
      }
    }

    console.log('the files that are the output of a run', stray);

                                                                
    expect(stray).toEqual([]);
  });
});
