import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                                 
  
                                                                                         
                                                                                           
                                                                            
   

const REPOSITORY = resolve(__dirname, '..', '..', '..');

                                       
const APPLICATION = join(REPOSITORY, 'workspace');

const PACK = ['capstone.yaml', '.env.example'];

describe('the project is one repository', () => {
  it('UT-OPS-16 holds no second repository inside the application', () => {
    console.log('the nested repository', existsSync(join(APPLICATION, '.git')));

    expect(existsSync(join(APPLICATION, '.git'))).toBe(false);
  });

  it('UT-OPS-16 tracks the application in the repository at the root', () => {
    const ignore = readFileSync(join(REPOSITORY, '.gitignore'), 'utf8');

    console.log('the ignore rules', ignore);

    expect(ignore).not.toMatch(/^workspace\/$/m);
  });

  it('UT-OPS-16 carries the whole project in one tree', () => {
    const missing = PACK.filter((name) => !existsSync(join(REPOSITORY, name)));

    console.log('the files the contract names that are missing', missing);

    expect(missing).toEqual([]);
    expect(existsSync(join(APPLICATION, 'src'))).toBe(true);
    expect(existsSync(join(APPLICATION, 'docker-compose.yml'))).toBe(true);
  });

  it('UT-OPS-16 keeps the real credential out of the repository', () => {
    const ignore = readFileSync(join(APPLICATION, '.gitignore'), 'utf8');

    console.log("the application's ignore rules", ignore);

    expect(ignore).toMatch(/^\.env$/m);
  });
});
