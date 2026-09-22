import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                                 
  
                                                                                       
                                                                                          
                                                                                    
                                                      
   

                                                                                 
const REPOSITORY = resolve(__dirname, '..', '..');

const PACK = ['capstone.yaml', '.env.example'];

                                                    
const PROJECT = ['src', 'db', 'test', 'scripts'];

   
                                       
  
                                                                                    
                                                                                      
                                                                                       
                                                                                  
                      
   
const ROOT_FILES = [
  '.dockerignore',
  '.env.example',
  '.gitattributes',
  '.gitignore',
  '.prettierignore',
  '.prettierrc.json',
  'BUILDLOG.md',
  'Dockerfile',
  'EVIDENCE.md',
  'README.md',
  'capstone.yaml',
  'docker-compose.yml',
  'eslint.config.js',
  'jest.config.js',
  'package-lock.json',
  'package.json',
  'plan.md',
  'tsconfig.build.json',
  'tsconfig.json',
];

                                                              
const OPERATOR_FILES = ['.env'];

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

  it('UT-OPS-16 holds nothing but the repository at the root', () => {
    const held = readdirSync(REPOSITORY, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort();

    const expected = [...ROOT_FILES, ...OPERATOR_FILES].sort();
    const ignoredArtifacts = ['Usage Metering Billing Engine Live Capstone.pdf'];
    const unexpected = held.filter(
      (name) => !expected.includes(name) && !ignoredArtifacts.includes(name),
    );

    console.log('the files at the root', held);

                                                                                       
                                                                                       
             
    expect(unexpected).toEqual([]);
  });
});
