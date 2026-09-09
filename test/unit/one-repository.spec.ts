import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                                 
  
                                                                                       
                                                                                          
                                                                                    
                                                      
   

                                                                                 
const REPOSITORY = resolve(__dirname, '..', '..');

const PACK = ['capstone.yaml', '.env.example'];

                                                    
const PROJECT = ['src', 'db', 'test', 'scripts'];

describe('the project is one repository', () => {
  it('UT-OPS-16 holds the application and the documents in one tree', () => {
    console.log('the repository root', REPOSITORY);

    expect(existsSync(join(REPOSITORY, 'package.json'))).toBe(true);
    expect(existsSync(join(REPOSITORY, 'docker-compose.yml'))).toBe(true);
    expect(existsSync(join(REPOSITORY, 'Dockerfile'))).toBe(true);
    for (const directory of PROJECT) {
      expect(existsSync(join(REPOSITORY, directory))).toBe(true);
    }
  });

  it('UT-OPS-16 holds no second repository inside the project', () => {
    const nested = PROJECT.filter((directory) => existsSync(join(REPOSITORY, directory, '.git')));

    console.log('the directories that hold a repository of their own', nested);

    expect(nested).toEqual([]);
  });

  it('UT-OPS-16 carries the whole project in one tree', () => {
    const missing = PACK.filter((name) => !existsSync(join(REPOSITORY, name)));

    console.log('the files the contract names that are missing', missing);

    expect(missing).toEqual([]);
  });

  it('UT-OPS-16 keeps the real credential out of the repository', () => {
    const ignore = readFileSync(join(REPOSITORY, '.gitignore'), 'utf8');

    console.log("the repository's ignore rules", ignore);

    expect(ignore).toMatch(/^\.env$/m);
  });
});
